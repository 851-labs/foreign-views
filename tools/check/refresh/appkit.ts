import { strict as assert } from "node:assert";
import { cp, mkdir, mkdtemp, readFile, rename, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { request } from "@foreign-views/core/inspect/client";
import { buildModules } from "../../cli/modules";
import { checkWindow } from "../window-check";

await mkdir(".build", { recursive: true });
const dir = await mkdtemp(resolve(".build/appkit-refresh-"));
const entry = join(dir, "App.ts"), dependency = join(dir, "step.ts"), caption = join(dir, "caption.txt");
const disposals = join(dir, "disposed.log");
const source = [
  'import { appendFileSync } from "node:fs";',
  'import { column, createHotState, NSButton, onHotDispose } from "@foreign-views/appkit";',
  'import { step } from "./step";',
  'import title from "./caption.txt" with { type: "text" };',
  'export const windowOptions = { title: "AppKit refresh test", width: 390, height: 220 };',
  'export default function App() {',
  '  const state = createHotState("counter", { clicks: 0 }, 1);',
  '  onHotDispose(() => appendFileSync(' + JSON.stringify(disposals) + ', title + "/" + step + "\\n"));',
  '  const label = () => title + " " + state.value.clicks;',
  '  const add = new NSButton({ title: label(), onPress() {',
  '    state.value.clicks += step;',
  '    add.set({ title: label() });',
  '  } });',
  '  return column([add], { padding: 30 });',
  '}',
].join("\n");

try {
  await Bun.write(entry, source);
  await Bun.write(dependency, "export const step = 1;");
  await Bun.write(caption, "Score");
  const env = { NODE_ENV: "development", FOREIGN_VIEWS_INSPECT_LABELS: "1", FOREIGN_VIEWS_INSPECT_ACTIONS: "1" };
  await checkWindow([process.execPath, "tools/cli/dev.ts", entry, "--inspect"], { env, expectedRejections: 1 },
    async ({ pid, commits, until }) => {
      const info = () => request(pid, { cmd: "info" });
      const expected = async (title: string) => {
        const page = await request(pid, { cmd: "tree", kind: "native" });
        assert.equal(page.total, 2);
        const target = page.nodes.find(n => n.label === title);
        assert(target, "Missing " + title + " in " + JSON.stringify(page));
        return target.id;
      };
      const press = (id: number) => request(pid, { cmd: "press", id });
      const edit = async (file: string, next: string) => {
        const n = commits.length;
        await Bun.write(file + ".tmp", next);
        await rename(file + ".tmp", file);
        await until(() => commits.length > n, "reload of " + file);
      };
      const broken = async (next: string) => {
        const before = await info();
        await Bun.write(entry, next);
        const until = Date.now() + 6000;
        while ((await info()).errors === before.errors && Date.now() < until) await Bun.sleep(40);
        assert.equal((await info()).errors, before.errors + 1);
        assert.equal((await info()).commits, before.commits);
      };
      assert.equal((await info()).renderer, "typescript");
      const old = await expected("Score 0");
      await press(old);
      await expected("Score 1");
      await edit(dependency, "export const step = 3;");
      await assert.rejects(press(old), /mounted/);
      const working = await expected("Score 1");
      await press(working);
      await expected("Score 4");
      await broken("export default function Broken(");
      await press(working);
      await expected("Score 7");
      await broken(source.replace("padding: 30", "padding: -5"));
      await press(working);
      await expected("Score 10");
      await edit(entry, source);
      await expected("Score 10");
      await edit(caption, "Total");
      await press(await expected("Total 10"));
      await expected("Total 13");
      await edit(entry, source.replace("clicks: 0 }, 1", "clicks: 0 }, 2"));
      await expected("Total 0");
      await Bun.sleep(250);
      assert.equal((await info()).errors, 2);
      assert.equal((await info()).pid, pid);
      assert.equal(commits.length, 10); // mount, five presses, four accepted edits
      console.log("AppKit · pid", pid, "· imported code + asset · old button survived syntax and Swift failures · 13 → 0 on version change");
    });
  const cleanups = (await readFile(disposals, "utf8")).trim().split("\n");
  assert.deepEqual(cleanups, ["Score/1", "Score/3", "Score/3", "Score/3", "Total/3", "Total/3"]);
  console.log("All six AppKit builds disposed exactly once, including rejection and shutdown");

  // Keep the compiled Swift targets while reloading the imported Metal asset.
  const scope = join(dir, "scope");
  await cp("apps/scope", scope, { recursive: true });
  await buildModules(scope, "debug");
  await checkWindow([process.execPath, "tools/cli/dev.ts", join(scope, "src/App.ts"), "--inspect"], { env },
    async ({ pid, commits, until }) => {
      const id = async (label: string) => {
        const node = (await request(pid, { cmd: "tree", search: label })).nodes.find(n => n.label === label);
        assert(node, "Missing " + label);
        return node.id;
      };
      await request(pid, { cmd: "press", id: await id("Pause") });
      await request(pid, { cmd: "slider", id: await id("Ribbon width"), value: 0.37 });
      const old = await id("Play");
      const asset = join(scope, "src/knot.metal");
      const before = commits.length;
      await Bun.write(asset, (await readFile(asset, "utf8")) + "\n// saved from the reload check\n");
      await until(() => commits.length > before, "Scope shader reload");
      assert.notEqual(await id("Play"), old);
      const slider = await request(pid, { cmd: "node", id: await id("Ribbon width") });
      assert.equal(slider.props.value, 0.37);
      assert.equal((await request(pid, { cmd: "info" })).errors, 0);
      await request(pid, { cmd: "press", id: await id("Play") });
      await id("Pause");
      console.log("Scope · pid", pid, "· shader edit kept the paused clock, ribbon width and both linked modules");
    });
} finally { await rm(dir, { recursive: true, force: true }); }
