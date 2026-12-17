import { $ } from "bun";
import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
import { basename, join } from "node:path";
import { stageBundle, stageSwiftProduct } from "../../tools/cli/release/bundle";

// Match the SDK app's icon byte-for-byte. Compile only the handwritten Swift
// reference, with the SDK release deployment target, stripping and signing.
export async function buildReference(example: string, dest: string) {
  const name = basename(example, ".app");
  const label = name === "TinyWindow";
  assert(label || name === "Mail Demo");
  const id = "local.foreign-views.reference." + (label ? "label" : "mail");
  const app = join(dest, name + ".app");
  await stageBundle(app, id, async stage => {
    const contents = join(stage, "Contents");
    const exe = join(contents, "MacOS", name);
    const product = join(stage, "..", "Reference");
    const sources = [join(import.meta.dir, "Reference.swift")];
    if (!label) sources.push("-DMAIL", join(import.meta.dir, "Mail.swift"));
    const target = (process.arch === "arm64" ? "arm64" : "x86_64") + "-apple-macosx26.0";
    await $`xcrun swiftc -O -whole-module-optimization -target ${target} -swift-version 6 -parse-as-library ${sources} -o ${product}`;
    for (const part of ["MacOS", "Resources"]) await mkdir(join(contents, part), { recursive: true });
    await stageSwiftProduct(product, exe);
    for (const resource of ["AppIcon.icns", "LICENSE"]) {
      await Bun.write(join(contents, "Resources", resource), Bun.file(join(example, "Contents/Resources", resource)));
    }
    const info = (await Bun.file("Info.plist").text())
      .replaceAll("Foreign Views", name).replace("local.foreign-views.demo", id);
    await Bun.write(join(contents, "Info.plist"), info);
    await $`codesign -fs - --no-strict ${stage}`.quiet();
    await $`codesign --verify --deep ${stage}`;
    const linked = (await $`otool -L ${exe}`.quiet()).text();
    assert.doesNotMatch(linked, /JavaScriptCore\.framework|libForeignViews|libbun/);
    const result = await $`${exe}`.env({ ...process.env, FOREIGN_VIEWS_OFFSCREEN: "1" }).quiet();
    assert.match(result.text(), /Laid out .+ offscreen/);
  });
  return app;
}
