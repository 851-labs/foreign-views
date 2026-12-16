import { $ } from "bun";
import { copyFile, mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const source = import.meta.dir;

function cargoEnv(work: string) {
  return { ...process.env, CARGO_HOME: join(work, "cargo"), CARGO_TARGET_DIR: join(work, "project/target") };
}

// Populate only the registry cache. Cargo has no compiled dependencies on the first measured run.
export async function prepare(work: string): Promise<string> {
  await mkdir(work, { recursive: true });
  const manifest = join(source, "Cargo.toml");
  const host = (await $`rustc -vV`.quiet()).text().match(/^host: (.+)$/m)?.[1];
  if (!host?.endsWith("-apple-darwin")) throw Error("The Pulse benchmark requires a macOS Rust toolchain");
  await $`cargo fetch --locked --manifest-path ${manifest} --target ${host}`.cwd(work).env(cargoEnv(work)).quiet();
  const config = Bun.TOML.parse(await Bun.file(manifest).text()) as { dependencies: { tauri: { version: string } } };
  return config.dependencies.tauri.version.slice(1);
}

// Preserve mtimes on unchanged inputs so that the edit trial only invalidates index.html.
async function stage(from: string, to: string) {
  const data = await readFile(from);
  if (await Bun.file(to).exists() && data.equals(await readFile(to))) return false;
  await Bun.write(to, data);
  return true;
}

export async function build({ work, web, icon, license, app }: {
  work: string; web: string; icon: string; license: string; app: string;
}): Promise<void> {
  const project = join(work, "project");
  for (const dir of ["src", "web", "icons"]) await mkdir(join(project, dir), { recursive: true });
  for (const file of ["Cargo.toml", "Cargo.lock", "build.rs", "tauri.conf.json", "src/main.rs"]) {
    await stage(join(source, file), join(project, file));
  }
  for (const file of ["index.html", "app.js", "style.css"]) await stage(join(web, file), join(project, "web", file));

  // generate_context! expects a PNG window icon. Ship the original ICNS in the bundle.
  const png = join(project, "icons/icon.png");
  if (await stage(icon, join(project, "icons/AppIcon.icns")) || !(await Bun.file(png).exists())) {
    await $`sips -s format png -z 32 32 ${icon} --out ${png}`.quiet();
  }
  await $`cargo build --release --frozen`.cwd(project).env(cargoEnv(work)).quiet();

  const contents = join(app, "Contents");
  const resources = join(contents, "Resources");
  await mkdir(join(contents, "MacOS"), { recursive: true });
  await mkdir(resources, { recursive: true });
  await $`ditto --norsrc --noextattr ${join(project, "target/release/pulse-tauri")} ${join(contents, "MacOS/Pulse")}`;
  await copyFile(icon, join(resources, "AppIcon.icns"));
  await copyFile(license, join(resources, "LICENSE"));
  const { identifier } = await Bun.file(join(project, "tauri.conf.json")).json();
  // Start as an agent. Tao selects the regular policy only for interactive launches.
  const info = (await Bun.file(join(source, "../../../Info.plist")).text())
    .replaceAll("Foreign Views", "Pulse").replace("local.foreign-views.demo", identifier)
    .replace("</dict>", "  <key>LSUIElement</key><true/>\n</dict>");
  await Bun.write(join(contents, "Info.plist"), info);
  await $`codesign -fs - ${app}`.quiet();
  await $`codesign --verify --strict --deep ${app}`.quiet();
}
