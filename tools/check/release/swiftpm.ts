// Exercise an external project, two products from a local package and a
// resource. A successful compile alone doesn't prove the distributed app works.
import { $ } from "bun";
import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createProject } from "../../create-app";
import { vendor } from "../../starters/scripts";
import { checkWindow } from "../window-check";

const base = await mkdtemp(join(tmpdir(), "foreign views library "));
const name = "LibraryApp";
const src = join(base, "workspace"), kit = join(src, "Color Kit");
const project = join(src, name), native = join(project, "src/native");
const built = join(project, "dist", name + ".app"), moved = join(base, name + ".app");
const entry = join(project, "src/App.ts");
const external = join(kit, "Sources", "Swatches", "Violet.swift");
const resource = join(kit, "Sources", "Swatches", "shade.txt");

async function screen(command: string[], cwd: string, label: string) {
  await checkWindow(command, { cwd }, async ({ commits, until }) => {
    assert.equal(commits[0].nodes, 2);
    await until(() => commits.some(c => c.nodes === 3), "SwiftPM result · " + label);
    console.log("Verified", label);
  });
}

async function version(n: number, shade: string) {
  await writeFile(resource, shade);
  await writeFile(external, `import Foundation
public func swatch() -> String {
    guard let url = Bundle.module.url(forResource: "shade", withExtension: "txt"),
          let shade = try? String(contentsOf: url, encoding: .utf8) else { return "missing" }
    return "v${n} " + shade
}
`);
  await writeFile(entry, `import { column, NSTextField } from "@foreign-views/appkit";
import { SwatchPanelView, requiredViews } from "./foreign-views.generated";
export const windowOptions = { title: "LibraryApp", width: 320, height: 200, requires: requiredViews };
export default function App() {
  const root = column([]);
  const widget = new SwatchPanelView({ onReady(title) {
    if (title === "[v${n} ${shade}]") root.setChildren([widget, new NSTextField({ text: title })]);
  } });
  root.setChildren([widget]);
  return root;
}
`);
}

delete process.env.FOREIGN_VIEWS_DEVELOPMENT_LIBRARY;
delete process.env.PACKAGE_RESOURCE_BUNDLE_PATH;
try {
  await createProject(project, "appkit");
  await $`bun install --offline --ignore-scripts`.cwd(project).quiet();
  for (const folder of [native, join(kit, "Sources/Swatches"), join(kit, "Sources/Formatting")])
    await mkdir(folder, { recursive: true });
  await writeFile(join(kit, "Package.swift"), `// swift-tools-version: 6.2
import PackageDescription
let package = Package(name: "LocalPalette", platforms: [.macOS(.v26)],
  products: [
    .library(name: "InkLabels", type: .dynamic, targets: ["Swatches"]),
    .library(name: "TitleFormat", targets: ["Formatting"])
  ],
  targets: [
    .target(name: "Swatches", resources: [.copy("shade.txt")]),
    .target(name: "Formatting")
  ])
`);
  await writeFile(join(kit, "Sources/Formatting/Title.swift"), 'public func formatTitle(_ s: String) -> String { "[" + s + "]" }\n');
  await writeFile(join(project, "foreign-views.json"), '{"modules":["./src/native"]}');
  await writeFile(join(native, "module.json"), JSON.stringify({
    module: "PaletteControls", sources: ["Panel.swift"],
    packages: ["InkLabels","TitleFormat"].map(product => ({ product, path: "../../../Color Kit" })),
    views: [{ type: "SwatchPanel", name: "test.swatch-panel@1", kind: "swiftui", props: {}, events: { onReady: "string" } }],
  }));
  await writeFile(join(native, "Panel.swift"), `import SwiftUI
import Swatches
import Formatting

struct SwatchPanel: View {
    let options: SwatchPanelOptions
    let events: SwatchPanelEvents
    var body: some View {
        let title = formatTitle(swatch())
        Text(title).onAppear { events.onReady(title) }
    }
}
`);
  await version(1, "indigo");
  await $`bun run modules`.cwd(project);
  await $`bun --no-install tsc --noEmit`.cwd(project);
  const generated = await Bun.file(join(project, "src/foreign-views.generated.ts")).text();
  assert(!generated.includes(base));
  const dev = [process.execPath, join(project, vendor, "tools/cli/dev.ts"), entry];
  await screen(dev, project, "original dynamic library, static library and resource");
  await version(2, "orchid");
  await screen(dev, project, "changed dependency and resource without regenerating the view");
  await $`bun run build`.cwd(project);
  const exe = join(built, "Contents/MacOS", name);
  const hash = Bun.hash(await Bun.file(exe).arrayBuffer());
  await writeFile(external, '#error("intentional dependency failure")\n');
  const result = await $`bun run build`.cwd(project).quiet().nothrow();
  assert.notEqual(result.exitCode, 0);
  assert.match(result.text() + result.stderr.toString(), /intentional dependency failure/);
  assert.equal(Bun.hash(await Bun.file(exe).arrayBuffer()), hash);
  await screen([exe], project, "last working release after dependency error");
  await version(3, "plum");
  await $`bun run build`.cwd(project);
  await $`bun run build --jsc`.cwd(project);
  const products = [moved, join(base,"jsc",name + ".app")];
  for (const [i, app] of products.entries()) {
    const output = i === 0 ? built : join(project, "dist", "jsc", name + ".app");
    await $`ditto --norsrc --noextattr ${output} ${app}`;
  }
  await rm(src, { recursive: true });
  for (const [i, app] of products.entries()) {
    assert((await readdir(join(app, "Contents/Frameworks"))).includes("libInkLabels.dylib"));
    const library = join(app, "Contents/Frameworks/libInkLabels.dylib");
    const symbols = (await $`xcrun nm -ap ${library}`.quiet()).text();
    assert(!symbols.includes(" OSO "), "SwiftPM library includes a local debug map");
    assert((await readdir(join(app, "Contents/Resources"))).some(file => file.endsWith(".bundle")));
    await $`codesign --verify --strict --deep ${app}`;
    await screen([join(app, "Contents/MacOS", name)], base,
      (i === 0 ? "Bun" : "JavaScriptCore") + " release after removing project and package");
  }
} finally {
  await rm(base, { recursive: true, force: true });
}
