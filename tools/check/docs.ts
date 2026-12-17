// Exercise the exact snippets rendered by the website and the offline guide.
// No browser or network access is needed. --windows also checks the live apps.
import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, readFile, readdir, rm, stat, symlink, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { $ } from "bun";
import { nativeDebug } from "../../packages/core/src/native-paths";
import { request } from "@foreign-views/core/inspect/client";
import { bindings, buildModules } from "../cli/modules";
import { bundlePanel } from "../cli/embed";
import { checkWindow } from "./window-check";
import reading from "../starters/reading-module.json";

const root = resolve(import.meta.dir, "../..");
const index = join(root, "docs");
const { html, snippets: blocks, referenceIds }: {
  html: string; snippets: { file?: string; text: string }[]; referenceIds: string[];
} =
  await $`${process.execPath} ${join(index, "scripts/prepare.ts")} --inspect`.json();
const ids = new Set<string>();
const links: string[] = [];
const snippets = new Map<string, string>();
const articles: string[] = [];
const examplePages = new Map<string, string>();
const counters = new Map([
  ["AppKitCounter.ts", "appkit"],
  ["Counter.tsx", "react"],
  ["SolidCounter.tsx", "solid"],
]);
const rewriter = new HTMLRewriter()
  .on("[id]", { element(e) {
    const id = e.getAttribute("id")!;
    assert(!ids.has(id), "Duplicate HTML ID " + id);
    ids.add(id);
  } })
  .on("article", { element(e) { articles.push(e.getAttribute("id")!); } })
  .on("article pre[data-file]", { element(e) {
    if (e.getAttribute("data-excerpt") !== "true") examplePages.set(e.getAttribute("data-file")!, articles.at(-1)!);
  } })
  .on("[href], [src], [aria-controls]", { element(e) {
    for (const name of ["href","src","aria-controls"]) {
      const value = e.getAttribute(name);
      if (value) links.push(name === "aria-controls" ? "#" + value : value);
    }
  } });
await rewriter.transform(new Response(html)).text();
// --inspect renders the articles alone. Each framework guide must contain
// the runnable counter that we exercise against the native host below.
for (const [file, page] of counters) {
  assert.equal(examplePages.get(file), page, "Expected " + file + " in the " + page + " guide");
}
// API pages are checked separately, but guides can link to any API member.
for (const id of referenceIds) {
  assert(!ids.has(id), "Duplicate documentation ID " + id);
  ids.add(id);
}
for (const { file: name, text: code } of blocks) {
  if (!name || !/\.(tsx?|swift|json)$/.test(name)) continue;
  assert(/^(Preferences\/)?(native\/)?[\w.-]+$/.test(name) && !snippets.has(name), "Invalid or duplicate snippet " + name);
  assert(!/&(?:[a-z]+|#\d+);/.test(code), "Unrecognized escape in " + name);
  snippets.set(name, code + "\n");
}

assert.deepEqual(JSON.parse(snippets.get("SwitchStyle.json")!),
  reading.views.find(v => v.type === "SystemToggle")!.initializer.modifiers,
  "The documented switch should use the tested modifiers");
const guides = new Map<string, string>();
for (const file of ["README.md", ...(await readdir(join(root,"docs"))).filter(f => f.endsWith(".md")).map(f => "docs/" + f)]) {
  guides.set(resolve(root, file), await readFile(resolve(root,file), "utf8"));
}

let checked = 0;
async function link(from: string, url: string) {
  const remote = /^https:\/\/github\.com\/851-labs\/foreign-views\/(?:blob|tree)\/main\/(.+)$/.exec(url);
  if (!remote && /^(https?:|mailto:)/.test(url)) return;
  const [path, fragment] = decodeURIComponent(remote?.[1] ?? url).split("#");
  const target = path ? resolve(remote ? root : from === index ? index : dirname(from), path) : from;
  assert(await stat(target).catch(() => false), "Broken link in " + relative(root,from) + " to " + url);
  if (fragment && target === index) assert(ids.has(fragment), "Missing #" + fragment);
  if (fragment && guides.has(target)) {
    const guide = guides.get(target)!;
    const headings = [...guide.matchAll(/^#{1,6} +(.+)$/gm)].map(m =>
      m[1].toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, "").replaceAll(" ","-"));
    assert(headings.includes(fragment) || guide.includes('name="' + fragment + '"'), "Missing anchor " + url);
  }
  checked++;
}
for (const url of links) await link(index, url);
for (const [file, source] of guides) {
  for (const [,url] of source.replace(/```[\s\S]*?```/g,"").matchAll(/\]\(([^)\s]+)\)/g)) await link(file,url);
}
console.log(articles.length, "articles ·", checked, "links and control targets");

const library = ["AppKit.ts", "React.tsx", "Solid.tsx"];
for (const file of library) {
  assert.equal(snippets.get(file), await readFile(join(index, "library", file), "utf8"),
    "Library source differs from the rendered example " + file);
}
for (const mode of ["development", "production"]) {
  await $`${process.execPath} ${join(index, "library/check.ts")}`.env({ ...process.env, NODE_ENV: mode });
}
if (process.argv.includes("--windows")) {
  await $`${process.execPath} ${join(index, "scripts/reference/swift.ts")} --check`;
}

await mkdir(join(root, ".build"), { recursive: true });
const dir = await mkdtemp(join(root, ".build/docs-"));
try {
  const prefs = join(dir, "Preferences");
  await mkdir(join(prefs, "native"), { recursive: true });
  await writeFile(join(prefs, "foreign-views.json"), '{"modules":["./native"]}');
  const demo = join(dir, "BadgeLab");
  const demoFiles = new Set(["foreign-views.json","native/module.json","native/Badge.swift","App.ts","main.ts"]);
  await mkdir(join(demo, "native"), { recursive: true });
  for (const [name, source] of snippets) {
    await writeFile(join(demoFiles.has(name) ? demo : dir, name), source);
  }
  await bindings(demo, false);
  await bindings(prefs, false);
  if (process.argv.includes("--windows")) await buildModules(prefs, "debug");
  // The testing guide writes files at the checkout root. Supply the two
  // relative app paths inside the disposable directory used by this check.
  await mkdir(join(dir, "apps"));
  for (const app of ["pulse", "pulse-solid"])
    await symlink(join(root, "apps", app), join(dir, "apps", app), "dir");
  const config = join(dir, "tsconfig.json");
  await writeFile(config, JSON.stringify({
    extends: "../../tsconfig.json", include: ["**/*.ts","**/*.tsx"], exclude: ["apps"],
  }));
  await $`bun --no-install tsc --project ${config}`;
  const tutorialTests = ["Pulse.test.tsx", "PulseSolid.test.ts", "Step.test.tsx"];
  for (const file of tutorialTests) assert(snippets.has(file), "Missing test example " + file);
  await $`${process.execPath} test ${tutorialTests.map(file => join(dir, file))}`;
  for (const entry of ["Panel.ts", "ReactPanel.tsx", "SolidPanel.tsx"]) {
    const script = await bundlePanel(join(dir, entry));
    assert(script.includes("__foreignPanel"), "Embedded program " + entry);
  }
  if (process.argv.includes("--windows")) {
    const modules = join(root, nativeDebug);
    await $`xcrun --sdk macosx swiftc -typecheck -I ${modules} -I ${join(modules,"Modules")} ${join(dir,"PanelView.swift")}`;
  }
  const sizes = await $`${process.execPath} ${join(dir,"Packets.ts")}`.text();
  assert.deepEqual(JSON.parse(sizes), [46,20]);
  console.log(snippets.size, "files · TypeScript and module generation passed · counter packets", sizes.trim());

  if (process.argv.includes("--windows")) {
    const env = { NODE_ENV: "development", FOREIGN_VIEWS_INSPECT_LABELS: "1", FOREIGN_VIEWS_INSPECT_ACTIONS: "1" };
    for (const name of [...library, ...counters.keys(), "Draft.ts", "Draft.tsx",
                        "SolidDraft.tsx", "Hello.tsx", "Inbox.ts", "Pages.ts", "Search.ts", "Mixed.ts",
                        "Studio.tsx", "Find.tsx", "Status.tsx", "Reading.tsx", "Playback.tsx", "Settings.tsx", "Catalog.tsx",
                        "Hybrid.tsx", "Wash.tsx", "BadgeLab/App.ts", "Preferences/App.ts"]) {
      assert(snippets.has(name) || snippets.has(name.split("/").at(-1)!), "Missing runnable example " + name);
      await checkWindow([process.execPath, "tools/cli/dev.ts", join(dir,name), "--inspect"], { env },
        async ({ pid, commits, until }) => {
          if (name === "BadgeLab/App.ts") {
            await until(() => commits.length >= 2, "Swift service result");
            assert.equal(commits[1].bytes, 19 + Buffer.byteLength("Harbor plan · Studio visit · Harbor notes"));
          }
          if (name === "Pages.ts") await until(() => commits.length >= 3, "last page and neighbor");
          if (name === "Find.tsx" || library.includes(name)) {
            async function control(label: string, kind = "sidebarItem") {
              const { nodes } = await request(pid, { cmd: "tree", kind, search: label });
              const row = nodes.find(node => node.label === label);
              assert(row, "Missing " + label + " in " + name);
              return row.id;
            }
            async function send(id: number, cmd: "press" | "toggle" | "text", value?: boolean | string) {
              const before = commits.length;
              await request(pid, { cmd, id, value });
              await until(() => commits.length > before, cmd + " in " + name);
            }
            const filter = await control("Filter folders", "field");
            if (name === "Find.tsx") {
              const toolbar = await control("Library", "toolbar");
              assert.equal((await request(pid, { cmd: "node", id: filter })).parent, toolbar);
              const [text] = (await request(pid, { cmd: "tree", kind: "text" })).nodes;
              assert(text, "Missing search result in " + name);
              for (const value of ["Books", ""]) {
                await send(filter, "text", value);
                const { recent } = await request(pid, { cmd: "bridge" });
                assert(recent.at(-1)?.changes.some(c => c.id === text.id && c.op === "patch"),
                  "Search must update the existing result in " + name);
              }
              assert.equal(await control("Filter folders", "field"), filter);
            } else {
              const books = await control("Books");
              await send(books, "toggle", true);
              await send(await control("Fiction"), "press");
              await send(filter, "text", "audio");
              assert.equal((await request(pid, { cmd: "tree", kind: "sidebarItem" })).total, 0);
              await send(filter, "text", "");
              const restored = await control("Books");
              assert.notEqual(restored, books);
              assert.equal((await request(pid, { cmd: "node", id: restored })).props.expanded, true);
              assert.equal((await request(pid, { cmd: "node", id: await control("Fiction") })).props.selected, true);
            }
            assert.equal((await request(pid, { cmd: "info" })).errors, 0);
          }
          const framework = counters.get(name);
          if (framework) {
            const info = await request(pid, { cmd: "info" });
            assert.equal(info.renderer, framework === "appkit" ? "typescript" : framework, "Wrong renderer for " + name);
          }
          const label = framework ? "Add one" : name === "Mixed.ts" ? "Confirm" : undefined;
          if (label) {
            const tree = await request(pid, { cmd: "tree", search: label });
            const button = tree.nodes.find(n => n.label === label);
            assert(button, "Missing " + label);
            const count = label === "Add one" ? 10 : 1;
            for (let step = 1; step <= count; step++) {
              await request(pid, { cmd: "press", id: button.id });
              await until(() => commits.length > step, "button update " + step + " in " + name);
              const edit = commits[step];
              assert.equal(edit.commands, 1);
              if (count === 1) continue;
              // Each measured counter sends one string property. AppKit
              // sends its label options together in a nativeConfig field.
              const text = String(step);
              const value = framework === "appkit" ? JSON.stringify({ text, size: 40, weight: "bold" }) : text;
              assert.equal(edit.properties, 1);
              assert.equal(edit.nodes, commits[0].nodes);
              assert.equal(edit.bytes, 19 + Buffer.byteLength(value));
            }
            if (count > 1) console.log(name, "· 10 presses · patch bytes", commits.slice(1).map(c => c.bytes).join(","));
          }
          console.log(name, "·", commits[0].nodes, "nodes", label ? "· button updated" : "");
        });
    }
  }
} finally { await rm(dir, { recursive: true, force: true }); }
