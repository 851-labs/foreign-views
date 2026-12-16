import { $ } from "bun";
import { createHash } from "node:crypto";
import { copyFile, mkdir, readdir, rename, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

const version = "40.10.2";
const archive = `electron-v${version}-darwin-arm64.zip`;
const release = `https://github.com/electron/electron/releases/download/v${version}`;
// Published in the same release's SHASUMS256.txt. Never install or fetch a runtime during the benchmark.
const digest = "e889b35e399f374f5dca932195287b373c4b43f8bf242e50c35f88a751511a13";

async function cachedZip() {
  if (process.env.FV_ELECTRON_ZIP) return resolve(process.env.FV_ELECTRON_ZIP);
  const cache = join(homedir(), "Library/Caches/electron");
  for (const folder of await readdir(cache, { withFileTypes: true }).catch(() => [])) {
    const zip = join(cache, folder.name, archive);
    if (folder.isDirectory() && await Bun.file(zip).exists()) return zip;
  }
  throw Error(`Set FV_ELECTRON_ZIP to a local copy of ${release}/${archive}`);
}

export async function prepare(work: string): Promise<string> {
  const zip = await cachedZip();
  const hash = createHash("sha256");
  for await (const chunk of Bun.file(zip).stream()) hash.update(chunk);
  if (hash.digest("hex") !== digest) throw Error(`Unexpected SHA-256 for ${zip}. See ${release}/SHASUMS256.txt`);
  const runtime = join(work, "electron-dist");
  await rm(runtime, { recursive: true, force: true });
  await $`ditto -x -k --norsrc --noextattr ${zip} ${runtime}`.quiet();
  return version;
}

const identifier = "local.foreign-views.pulse.electron";

async function renameExecutable(bundle: string, suffix: string, id: string) {
  const contents = join(bundle, "Contents");
  const plist = join(contents, "Info.plist");
  const info = (await $`plutil -convert json -o - ${plist}`.quiet()).json();
  const name = "Pulse" + suffix;
  await rename(join(contents, "MacOS", "Electron" + suffix), join(contents, "MacOS", name));
  Object.assign(info, { CFBundleIdentifier: id, CFBundleName: name, CFBundleDisplayName: name, CFBundleExecutable: name });
  if (!suffix) {
    // Start as an agent even before JS loads. Only interactive launches opt into the Dock.
    info.LSUIElement = true;
    info.CFBundleIconFile = "AppIcon.icns";
    info.CFBundleShortVersionString = info.CFBundleVersion = "1.0.0";
    delete info.ElectronAsarIntegrity; // The stock welcome app has been replaced.
    delete info.NSAppTransportSecurity;
  }
  await Bun.write(plist, JSON.stringify(info));
  await $`plutil -convert xml1 ${plist}`.quiet();
}

type Inputs = { work: string; web: string; icon: string; license: string; app: string };

export async function build({ work, web, icon, license, app }: Inputs): Promise<void> {
  const runtime = join(work, "electron-dist");
  const contents = join(app, "Contents");
  const resources = join(contents, "Resources");
  const frameworks = join(contents, "Frameworks");
  await $`ditto --norsrc --noextattr ${join(runtime, "Electron.app")} ${app}`.quiet();
  await renameExecutable(app, "", identifier);
  await rm(join(resources, "default_app.asar"));
  await rm(join(resources, "electron.icns"));
  await copyFile(icon, join(resources, "AppIcon.icns"));
  await copyFile(license, join(resources, "LICENSE"));
  await copyFile(join(runtime, "LICENSE"), join(resources, "LICENSE.electron"));
  await copyFile(join(runtime, "LICENSES.chromium.html"), join(resources, "LICENSES.chromium.html"));

  const source = join(resources, "app");
  await mkdir(source);
  for (const file of ["index.html", "app.js", "style.css"]) await copyFile(join(web, file), join(source, file));
  await copyFile(join(import.meta.dir, "main.cjs"), join(source, "main.cjs"));
  await Bun.write(join(source, "package.json"), JSON.stringify({ name: "Pulse", version: "1.0.0", main: "main.cjs" }));

  for (const role of ["", "GPU", "Renderer", "Plugin"]) {
    const suffix = role ? ` Helper (${role})` : " Helper";
    const helper = join(frameworks, "Pulse" + suffix + ".app");
    await rename(join(frameworks, "Electron" + suffix + ".app"), helper);
    await renameExecutable(helper, suffix, identifier + ".helper" + (role ? "." + role.toLowerCase() : ""));
  }

  // Seal the unchanged libraries and helper executables before their enclosing bundles.
  const electron = join(frameworks, "Electron Framework.framework");
  const nested = [join(electron, "Helpers/chrome_crashpad_handler"), join(frameworks, "Squirrel.framework/Resources/ShipIt")];
  for (const file of await readdir(join(electron, "Libraries"))) {
    if (file.endsWith(".dylib")) nested.push(join(electron, "Libraries", file));
  }
  await $`codesign -fs - ${nested}`.quiet();
  await $`codesign -fs - ${(await readdir(frameworks)).map(name => join(frameworks, name))}`.quiet();
  await $`codesign -fs - ${app}`.quiet();
  await $`codesign --verify --deep --strict ${app}`.quiet();
}
