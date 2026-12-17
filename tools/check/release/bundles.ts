// Stage exactly the files a ZIP recipient gets. Cloud-synced checkouts may
// attach com.apple.FinderInfo to .app folders as soon as they are created.
import { strict as assert } from "node:assert";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { $ } from "bun";
import { request } from "@foreign-views/core/inspect/client";
import { sdkRoot } from "../../cli/project";
import { targets, windowTargets } from "../../cli/targets";
import { enforceSize } from "./bundle-size";
import { verifyEmbedded } from "./embedded";
import { checkWindow } from "../window-check";
import { visibleTests } from "../verification";

const jsc = process.argv.includes("--jsc");
const directory = process.argv.slice(2).find(arg => arg !== "--jsc");
const source = directory ? resolve(directory) : resolve(sdkRoot, jsc ? ".build/jsc" : ".");
const included = jsc ? windowTargets : Object.keys(targets) as (keyof typeof targets)[];
const scratch = await mkdtemp(resolve(tmpdir(), "foreign-views-test-"));
const license = await Bun.file(resolve(sdkRoot, "LICENSE")).text();
const sizes: number[][] = [];
try {
  for (const id of included) {
    const name = targets[id];
    const app = resolve(scratch, name + ".app");
    await $`ditto --norsrc --noextattr ${resolve(source, name + ".app")} ${app}`;
    await $`codesign --verify --strict --deep ${app}`;
    assert.equal(await Bun.file(resolve(app, "Contents/Resources/LICENSE")).text(), license, name + " license");
    enforceSize((jsc || id === "swatchbook" ? "jsc/" : "bun/") + name, app);
    const exe = resolve(app, "Contents/MacOS", name);
    const host = jsc || id === "swatchbook" ? exe : resolve(app, "Contents/Frameworks/libForeignViewsNative.dylib");
    const symbols = (await $`xcrun nm -ap ${host}`.quiet()).text();
    assert(!symbols.includes(" OSO "), name + " includes a Swift object-file map");
    // Inspect the linked binary independently of the JavaScript graph. A
    // weak Swift overlay such as libswiftMetal is not a Metal framework link.
    const products = (await $`otool -L ${host}`.quiet()).text();
    for (const [framework, apps] of Object.entries({
      WebKit: ["lumen", "relay", "waveform"],
      MetalKit: ["lumen", "relay", "scope"],
      Metal: ["lumen", "relay", "scope"],
    })) {
      assert.equal(products.includes("/" + framework + ".framework/"), apps.includes(id), name + " links " + framework);
    }
    for (const [type, apps] of Object.entries({
      WindowNavigation: ["mail"], SummaryList: ["mail"],
      FixedRows: ["mail", "relay", "inspector"], EmbeddedImage: ["folio", "siri"],
      TableControl: ["logbook", "scope"], PagedTableControl: ["logbook"],
      SearchControl: ["logbook", "folio"], SegmentsControl: ["logbook", "scope", "tidepool"],
      ButtonControl: ["logbook", "swatchbook"], EditorControl: ["logbook"],
    })) {
      const symbol = new RegExp("ForeignViewsNative" + type.length + type);
      assert.equal(symbol.test(symbols), apps.includes(id), name + " includes " + type);
    }
    const bytes = Buffer.from(await Bun.file(host).arrayBuffer());
    if (!visibleTests()) assert(bytes.includes("FOREIGN_VIEWS_OFFSCREEN"), "Rebuild " + name + " with offscreen support first");
    assert(!bytes.includes(sdkRoot + "/"), name + " includes the checkout path");
    if (jsc) {
      const script = await Bun.file(resolve(app, "Contents/Resources/Main.js")).text();
      assert(script.includes("__foreignHost") && !script.includes("bun:ffi"), "Standalone entry");
      assert.match(products, /JavaScriptCore\.framework/);
      assert.doesNotMatch(products, /libForeignViewsNative/);
      assert(!await Bun.file(resolve(app,"Contents/Frameworks/libForeignViewsNative.dylib")).exists());
    }
    if (id === "swatchbook") {
      await verifyEmbedded(exe, scratch);
      console.log(name, "· strict signature · two Swift-hosted panels per renderer");
      await rm(app, { recursive: true });
      continue;
    }
    const env = { FOREIGN_VIEWS_INSPECT: "1", FOREIGN_VIEWS_INSPECT_ACTIONS: "1" };
    await checkWindow([exe], { cwd: scratch, env }, async ({ pid, commits, until }) => {
      // Give the standalone runtime time to load its fonts, shaders and web content.
      if (id === "lumen" || id === "relay") {
        await until(() => commits.some((row, i) => i > 0 && row.nodes > 0), "live update");
      }
      if (id === "folio") {
        await until(() => commits.some(c => c.bytes > 30_000 && c.nodes >= 90), "Folio previews");
        assert(commits.every(c => c.bytes < 128 * 1024), "Document crossed the bridge");
      }
      await Bun.sleep(550);
      await assert.rejects(request(pid, { cmd: "info" }), /No private inspector|No running Foreign Views/);
      const { nodes, bytes } = commits[0];
      if (id === "pulse" || id === "pulse-solid") sizes.push([nodes, bytes]);
      console.log(name, "· strict signature ·", nodes, "nodes ·", bytes, "bytes · inspector off");
    });
    await rm(app, { recursive: true });
  }
  assert.equal(sizes.length, 2);
  assert.deepEqual(sizes[0], sizes[1]);
  console.log(included.length, jsc ? "JavaScriptCore" : "default", "apps launched, unmounted and exited cleanly.");
} finally {
  await rm(scratch, { force: true, recursive: true });
}
