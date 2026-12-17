import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { request } from "@foreign-views/core/inspect/client";
import { initialState, visible } from "../../../apps/mail/src/model";
import { checkWindow } from "../window-check";

const [first] = visible(initialState());
const files = Array.from(new Bun.Glob("**/*").scanSync("apps/mail"));
assert(!files.some(path => /\.swift$|(?:^|\/)foreign-views\.(generated\.ts|json)$/.test(path)), "Mail must use the stock SDK");
const capture = process.env.FOREIGN_VIEWS_SNAPSHOT;
const env = {
  FOREIGN_VIEWS_MAIL_TABLE: "0", FOREIGN_VIEWS_INSPECT_LABELS: "1", FOREIGN_VIEWS_INSPECT_ACTIONS: "1",
  ...(capture && { FOREIGN_VIEWS_SNAPSHOT: capture, FOREIGN_VIEWS_SNAPSHOT_DELAY: "3.5" }),
};

await checkWindow([process.execPath, "tools/cli/dev.ts", "mail", "--inspect"], { env }, async ({ pid, commits, until }) => {
  const find = async (name: string) => (await request(pid, { cmd: "tree", search: name })).nodes.find(n => n.label === name);
  async function send(name: string, value?: string) {
    const n = await find(name);
    assert(n && !n.disabled, "Missing enabled control " + name);
    if (value === undefined) await request(pid, { cmd: "press", id: n.id });
    else await request(pid, { cmd: "text", id: n.id, value });
  }
  const rows = async (kind: string) => (await request(pid, { cmd: "tree", kind })).nodes;
  assert.equal((await rows("list")).length, 1);
  assert.equal((await rows("splitView")).length, 1);
  assert.equal((await rows("splitPane")).length, 2);
  const [toolbar] = await rows("toolbar");
  const [sidebar] = await rows("sidebar");
  const search = await find("Search");
  assert(toolbar && sidebar && search?.parent === toolbar.id);
  await send("Hide Sidebar");
  await send("Show Sidebar");
  assert.equal((await rows("sidebar"))[0]?.id, sidebar.id);
  await send("Finish downloading messages");
  await send(first.subject);
  assert(await find("Mark as Unread"), "Reader did not open");
  await send("Use AppKit List");
  const [table] = await rows("native");
  assert(table && !(await rows("list")).length, "List did not switch to AppKit");
  assert(await find("Mark as Unread"), "Reader lost selection");
  await send("Show Selected Message");
  await send("Focus Message List");
  const bridge = await request(pid, { cmd: "bridge" });
  assert.equal(bridge.recent.flatMap(c => c.changes).filter(c => c.op === "invoke" && c.id === table.id).length, 2);
  if (capture) {
    const file = Bun.file(capture);
    const deadline = Date.now() + 10_000;
    while (!await file.exists() && Date.now() < deadline) await Bun.sleep(60);
    assert(await file.exists(), "Missing Mail snapshot");
  }
  await send("Blue");
  const mark = (await request(pid, { cmd: "bridge" })).recent.at(-1)!;
  assert.deepEqual(mark.changes.find(c => c.id === table.id)?.keys, ["nativeConfig"]);
  await send("Search", "wor");
  const before = (await request(pid, { cmd: "info" })).commits;
  await send("Search", "work");
  const narrow = (await request(pid, { cmd: "bridge" })).recent.filter(c => c.seq > before);
  assert(!narrow.some(c => c.changes.some(v => v.id === table.id)));
  await send("Search", "miller");
  assert.equal((await rows("native"))[0].id, table.id);
  await send("Search", "no matches for this message");
  assert.equal((await rows("native")).length, 0);
  await send("Search", "");
  assert.notEqual((await rows("native"))[0].id, table.id);
  assert.equal((await find("Search"))?.id, search.id);
  await send("New Message");
  assert(await find("Save Draft"));
  await send("To", "reader@example.com");
  await send("Subject", "Typed in TypeScript");
  await send("Cancel");
  assert(await find("Search"));
  await send("All Junk");
  await send("Oldest");
  await send("Use AppKit List");
  await until(() => commits.length > 10, "Mail integration updates");
  assert.equal((await rows("list")).length, 1);
  assert.equal((await rows("native")).length, 0);
  console.log("Mail · selection, commands, flag, search, empty results, 468 messages and return to SwiftUI");
});

// Verify the stock SDK list, command decoding and teardown in all adapters.
await mkdir(".build", { recursive: true });
const dir = await mkdtemp(resolve(".build/mail-window-"));
try {
  const setup = [
    'import { summaryList, SummaryListView } from "@foreign-views/appkit";',
    'import { mailSnapshot, tableProps } from "../../apps/mail/src/table";',
    'import { initialState, reduceMail, visible } from "../../apps/mail/src/model";',
    'import type { NativeHandle } from "@foreign-views/core";',
    'export const windowOptions = { title: "Messages", width: 400, height: 470, requires: [summaryList] };',
    'const data = mailSnapshot(visible(reduceMail(initialState(), { type: "finishSync" })));',
    'const props = tableProps(data, 1, () => {}, () => {});',
  ];
  for (const name of ["appkit","react","solid"]) {
    const entry = join(dir, name === "appkit" ? "Mail.ts" : name + ".tsx");
    const solid = name === "solid";
    const code = name === "appkit" ? [
      'import { column, NSButton } from "@foreign-views/appkit";',
      'export default function Demo() {',
      '  const table = new SummaryListView(props);',
      '  return column([new NSButton({ title: "Reveal", onPress: () => table.command("reveal", 1) }), table]);',
      '}',
    ] : [
      'import { nativeComponent } from "@foreign-views/' + name + '";',
      'import { Button, VStack } from "@foreign-views/swiftui/' + name + '";',
      solid ? '' : 'import { useRef } from "react";',
      'const Rows = nativeComponent(summaryList);',
      'export default function Demo() {',
      solid ? '  let table!: NativeHandle<typeof summaryList>;' : '  const table = useRef<NativeHandle<typeof summaryList>>(null);',
      '  return <VStack fill grow>',
      '    <Button label="Reveal" onPress={() => ' + (solid ? 'table' : 'table.current!') + '.command("reveal", 1)} />',
      '    <Rows ref={table} {...props} />',
      '  </VStack>;',
      '}',
    ];
    const source = [solid ? "/** @jsxImportSource @foreign-views/solid */" : "", ...setup, ...code].join("\n");
    const navigation = source.replace("export default function Demo", "function Messages") + "\n" + [
      'import { Sidebar, SidebarItem, SplitView, SplitPane, Toolbar } from "@foreign-views/appkit' +
        (name === "appkit" ? "" : "/" + name) + '";',
      ...(name === "appkit" ? [
        'import { Button } from "@foreign-views/swiftui";',
        'export default function Demo() { return new SplitView([',
        '  new Toolbar([new Button({ label: "Compose", onPress() {} })]),',
        '  new Sidebar([new SidebarItem([], { label: "Inbox", onPress() {} })]),',
        '  new SplitPane([Messages()]),',
        ']); }',
      ] : [
        'export default function Demo() { return <SplitView>',
        '  <Toolbar><Button label="Compose" onPress={() => {}} /></Toolbar>',
        '  <Sidebar><SidebarItem label="Inbox" onPress={() => {}} /></Sidebar>',
        '  <SplitPane><Messages /></SplitPane>',
        '</SplitView>; }',
      ]),
    ].join("\n");
    await writeFile(entry, source);
    await checkWindow([process.execPath, "tools/cli/dev.ts", entry, "--inspect"],
      { env: { ...env, FOREIGN_VIEWS_SNAPSHOT: "" } }, async ({ pid, until, commits }) => {
        assert((await request(pid, { cmd: "tree", kind: "native" })).nodes.length > 0);
        const [button] = (await request(pid, { cmd: "tree", search: "Reveal" })).nodes;
        assert(button, "Missing reveal button");
        await request(pid, { cmd: "press", id: button.id });
        await until(() => commits.length > 1, "reveal message");
        assert.equal(commits[1].commands, 1);
        assert.equal(commits[1].properties, 0);
        assert.equal((await request(pid, { cmd: "bridge" })).recent.at(-1)?.changes[0].op, "invoke");
        // Start without a navigation import. A live edit must be able to add
        // the window controllers and tear them down again in the same process.
        for (const text of [navigation, source]) {
          const before = commits.length;
          await writeFile(entry, text);
          await until(() => commits.length > before, "live edit to window navigation");
          for (const kind of ["toolbar", "sidebar"]) {
            const { nodes } = await request(pid, { cmd: "tree", kind });
            assert.equal(nodes.length, text === navigation ? 1 : 0, name + " " + kind);
          }
          assert((await request(pid, { cmd: "tree", search: "Reveal" })).nodes.length);
          assert.equal((await request(pid, { cmd: "info" })).errors, 0);
        }
        console.log(name, "· 145 messages · reveal", commits[1].bytes, "bytes · live window edits");
      });
    await writeFile(join(dir, name + "-navigation." + (name === "appkit" ? "ts" : "tsx")), navigation);
  }
  const config = join(dir, "tsconfig.json");
  await writeFile(config, JSON.stringify({
    extends: "../../tsconfig.json", include: ["*.ts", "*.tsx"],
  }));
  const tsc = Bun.spawn(["bun", "--no-install", "tsc", "--project", config], { stdout: "inherit", stderr: "inherit" });
  assert.equal(await tsc.exited, 0);
} finally {
  await rm(dir, { recursive: true, force: true });
}
