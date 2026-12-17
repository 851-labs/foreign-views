import { $ } from "bun";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { nativePackage, nativeRelease } from "../../../packages/core/src/native-paths";
import { stageBundle, stageHost, stageSwiftProduct, stageWindow } from "./bundle";
import { sourceDirectory, usesSolid } from "../project";
import { buildModules, buildWindowHost, nativeOmissions } from "../modules";

let stockHostBuilt = false;

type Build = {
  name: string; dir: string; id: string; app: string; icon: string;
  embedded?: boolean; preview?: boolean; solid?: boolean; jsc?: boolean; allNative?: boolean;
  /** An isolated native cache for independent builds. */
  cache?: string;
};

/** Common release path for the CLI and signed desktop comparisons.
 * Run at the SDK root with a prepared icon set or an ICNS file. */
export async function buildApplication({
  name, dir, id, app, icon, embedded, preview = false, solid = false, jsc, allNative = false, cache,
}: Build) {
  const entry = resolve(sourceDirectory(dir), "main.ts");
  await stageBundle(app, id, async staged => {
    const contents = staged + "/Contents";
    const exe = contents + "/MacOS/" + name;
    for (const part of ["MacOS","Frameworks","Resources"]) await mkdir(contents + "/" + part, { recursive: true });
    await Bun.write(contents + "/Resources/LICENSE", Bun.file("LICENSE"));
    const iconPath = contents + "/Resources/AppIcon.icns";
    if (icon.endsWith(".icns")) await Bun.write(iconPath, Bun.file(icon));
    else await $`iconutil -c icns ${icon} -o ${iconPath}`;
    const features = (graph?: Bun.BuildMetafile) => {
      const omitted = nativeOmissions(allNative ? undefined : graph);
      if (omitted.length) console.log(name, "· omitted", omitted.length, "unused native features");
      return omitted;
    };
    if (jsc) {
      const { compileWindow } = await import("../embed");
      const { script, metafile } = await compileWindow(entry, solid);
      const host = await buildWindowHost(dir, undefined, false, features(metafile), cache);
      await stageWindow(host, exe, contents, script);
    } else if (embedded) {
      const { buildPanelHost } = await import("./panel-host");
      const { product, scripts } = await buildPanelHost(dir, ["AppKit.ts", "React.tsx", "Solid.tsx"],
        preview, allNative);
      if (preview) await $`ditto --norsrc --noextattr ${product} ${exe}`;
      else await stageSwiftProduct(product, exe);
      for (const [file, script] of scripts) await Bun.write(contents + "/Resources/" + file, script);
    } else {
      let graph: Bun.BuildMetafile | undefined;
      if (solid || usesSolid(await Bun.file(entry).text(), "ts")) {
        const { buildSolid } = await import("@foreign-views/solid/compiler");
        graph = await buildSolid(entry, exe);
      } else {
        // Keep the graph outside the signed .app, inside stageBundle's scratch folder.
        const meta = resolve(staged, "..", "bundle-meta.json");
        await $`bun build --compile --production ${entry} --outfile ${exe} --metafile=${meta}`;
        graph = await Bun.file(meta).json();
      }
      const host = await buildModules(dir, "release", features(graph), cache);
      if (!host && !stockHostBuilt) {
        await $`swift build --package-path ${nativePackage} -c release`;
        stockHostBuilt = true;
      }
      await stageHost(host ?? nativeRelease + "/libForeignViewsNative.dylib", contents, !!host);
    }
    const plist = (await Bun.file("Info.plist").text())
      .replaceAll("Foreign Views", name).replace("local.foreign-views.demo", id);
    await Bun.write(contents + "/Info.plist", plist);
    await $`codesign -fs - --no-strict ${staged}`.quiet();
    await $`codesign --verify --deep ${staged}`;
  });
}
