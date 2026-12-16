import { $ } from "bun";
import { lstat, mkdir, mkdtemp, readdir, rename, rm } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";

/** Publish a complete, verified app in one move. Failed builds and removed
 * package resources must not contaminate the current working copy. */
export async function stageBundle(target: string, identifier: string, build: (path: string) => Promise<void>) {
  const output = resolve(target);
  await mkdir(dirname(output), { recursive: true });
  const scratch = await mkdtemp(join(dirname(output), ".foreign-views-build-"));
  const next = join(scratch, basename(output)), previous = join(scratch, "previous");
  let restore = false;
  try {
    await build(next);
    const current = await lstat(output).catch(error => {
      if (error.code !== "ENOENT") throw error;
      return undefined;
    });
    if (current) {
      if (!current.isDirectory() || !(await Bun.file(join(output, "Contents/Info.plist")).text().catch(() => ""))
        .includes("<key>CFBundleIdentifier</key><string>" + identifier + "</string>"))
        throw Error("Refusing to replace an unrelated path at " + output);
      await rename(output, previous);
      restore = true;
    }
    await rename(next, output);
    restore = false;
  } finally {
    // If a restore itself fails, preserve the backup rather than cleaning it.
    if (restore) await rename(previous, output);
    await rm(scratch, { recursive: true, force: true });
  }
}

/** Only copy release Mach-O products here. SwiftPM keeps the full debug
 * map and dSYM locally. Sign the staged copy after removing the map. */
export async function stageSwiftProduct(product: string, destination: string) {
  await $`xcrun strip -S -o ${destination} ${product}`.quiet();
}

/** SwiftPM builds the linked host in a package dedicated to this app.
 * Stage sibling dynamic products and resources in the app's standard paths. */
export async function stageHost(host: string, contents: string, linked: boolean) {
  await stageProducts(host, contents, linked, [basename(host)]);
}

export async function stageWindow(host: string, exe: string, contents: string, js: string) {
  await stageSwiftProduct(host, exe);
  await Bun.write(join(contents, "Resources", "Main.js"), js);
  await stageProducts(host, contents, true, []);
}

async function stageProducts(host: string, contents: string, linked: boolean, libs: string[]) {
  const dir = dirname(host);
  if (linked) {
    for (const item of await readdir(dir, { withFileTypes: true })) {
      if (item.isFile() && item.name.endsWith(".dylib") && item.name !== basename(host)) libs.push(item.name);
      if (item.isDirectory() && item.name.endsWith(".bundle")) {
        await $`ditto --norsrc --noextattr ${join(dir, item.name)} ${join(contents, "Resources", item.name)}`;
      }
    }
  }
  for (const name of libs) {
    const lib = join(contents, "Frameworks", name);
    await stageSwiftProduct(join(dir, name), lib);
    await $`codesign -fs - ${lib}`.quiet();
  }
}
