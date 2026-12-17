import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { request } from "@foreign-views/core/inspect/client";
import { bindings, buildModules } from "../../cli/modules";
import { checkWindow } from "../window-check";

const app = resolve("apps/folio");
await bindings(app, true);
await mkdir(".build", { recursive:true });
const dir = await mkdtemp(resolve(".build/folio-"));
try {
  await writeFile(join(dir, "foreign-views.json"), JSON.stringify({
    modules: ["../../apps/folio/src/native", "../../apps/folio/tests"],
  }));
  await bindings(dir, false);
  await buildModules(dir, "debug");
  const entry = join(dir, "Check.ts");
  await writeFile(entry, [
    'import Folio, { windowOptions as original } from "../../apps/folio/src/App";',
    'import { Button } from "@foreign-views/swiftui";',
    'import { requiredNative, FolioChecksView } from "./foreign-views.generated";',
    'export const windowOptions = { ...original, requires: requiredNative };',
    'export default function App() {',
    '  const root = Folio();',
    '  const run = new Button({label:"Verify", onPress:() => probe.command("verify")});',
    '  const probe = new FolioChecksView({layout:{width:1}, onResult: result => run.set({label:"Result " + result})});',
    '  return root.setChildren([...root.children, run, probe]);',
    '}',
  ].join("\n"));

  await checkWindow([process.execPath, "tools/cli/dev.ts", entry, "--inspect"], {
    env: { FOREIGN_VIEWS_INSPECT_LABELS: "1", FOREIGN_VIEWS_INSPECT_ACTIONS: "1" },
  }, async ({ commits, pid, until }) => {
    const tree = async (kind?: string) => (await request(pid, { cmd: "tree", kind, limit: 250 })).nodes;
    const control = async (name: string) => (await tree()).find(node => node.label === name);
    const selected = async (title: string) => {
      const node = await control(title);
      return node && (await request(pid, { cmd:"node", id:node.id })).props.selected === true;
    };
    async function press(label: string) {
      const button = await control(label);
      assert(button && !button.disabled && !button.hidden, "Missing enabled " + label);
      await request(pid, { cmd:"press", id:button.id });
    }
    async function waitFor(test: () => Promise<unknown>, message: string) {
      for (let i = 0; i < 200; i++) {
        if (await test()) return;
        await Bun.sleep(30);
      }
      assert.fail(message);
    }
    await until(() => commits.some(c => c.bytes > 30_000), "six PDF previews");
    assert.equal((await tree("image")).length, 6);
    assert(await selected("Sea nettle"));
    assert((await control("Previous page"))?.disabled);
    const start = commits.length;
    await press("Next page");
    await waitFor(() => selected("Feather star"), "forward");
    await press("Bookmark page");
    assert(await selected("Bookmarked, Feather star"));
    await press("Nautilus");
    await waitFor(() => selected("Nautilus"), "last page");
    assert((await control("Next page"))?.disabled);
    assert(commits.slice(start).every(c => c.bytes < 2_000), "navigation resent a thumbnail");
    const bytes = commits.slice(0, start).reduce((n, c) => Math.max(n, c.bytes), 0);
    await press("Show bookmarks");
    assert.equal((await tree("action")).length, 1);
    await press("Bookmarked, Feather star");
    await waitFor(() => selected("Bookmarked, Feather star"), "bookmark");
    await press("Show all pages");
    await press("Remove bookmark");
    assert.equal((await tree("action")).length, 6);
    await press("Verify");
    await waitFor(async () => (await tree()).some(n => n.label?.startsWith("Result ")), "native actions");
    assert.equal((await tree()).find(n => n.label?.startsWith("Result "))?.label, "Result verified");
    assert.equal((await tree("action")).length, 3);
    assert(await selected("Sea fan"));
    assert.equal((await request(pid, { cmd:"info" })).errors, 0);
    console.log("Folio · six thumbnails", bytes, "bytes · navigation, bookmarks, menu zoom, focus and 3 search hits verified");
  });
} finally {
  await rm(dir, { recursive:true, force:true });
}
