import { $ } from "bun";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { stageSwiftProduct } from "../../../tools/cli/release/bundle";

const flags = ["-O", "-whole-module-optimization", "-target", "arm64-apple-macosx26.0",
  "-swift-version", "6", "-parse-as-library", "-D", "PULSE_STANDALONE"];
const main = join(import.meta.dir, "Application.swift");

// Exercise the same view in a separate process, outside all timed builds.
// Only this executable forces SwiftUI's accessibility tree on.
export async function verifyControls(work: string): Promise<void> {
  await mkdir(work, { recursive: true });
  const source = join(import.meta.dir, "../../pulse/Reference.swift");
  const test = join(import.meta.dir, "Controls.swift");
  const exe = join(work, "PulseControls");
  await $`xcrun swiftc ${flags} -D PULSE_CONTROLS ${main} ${source} ${test} -o ${exe}`;
  const result = Bun.spawnSync([exe], {
    env: { ...process.env, FOREIGN_VIEWS_OFFSCREEN: "1" }, timeout: 15_000, stderr: "pipe",
  });
  if (!result.success || result.stdout.toString().trim() !== "pulse-ok")
    throw Error("Pulse SwiftUI control check failed. " + (result.stderr.toString() || result.exitCode));
}

export async function build({ work, source, icon, license, app }: {
  work: string; source: string; icon: string; license: string; app: string;
}): Promise<void> {
  const product = join(work, "Pulse");
  const contents = join(app, "Contents");
  const resources = join(contents, "Resources");
  await mkdir(work, { recursive: true });
  await $`xcrun swiftc ${flags} ${main} ${source} -o ${product}`;
  await mkdir(join(contents, "MacOS"), { recursive: true });
  await mkdir(resources, { recursive: true });
  await stageSwiftProduct(product, join(contents, "MacOS", "Pulse"));
  await Bun.write(join(resources, "AppIcon.icns"), Bun.file(icon));
  await Bun.write(join(resources, "LICENSE"), Bun.file(license));
  const info = (await Bun.file(join(import.meta.dir, "../../../Info.plist")).text())
    .replaceAll("Foreign Views", "Pulse").replace("local.foreign-views.demo", "local.foreign-views.pulse.swift")
    .replace("</dict>", "  <key>LSUIElement</key><true/>\n</dict>");
  await Bun.write(join(contents, "Info.plist"), info);
  await $`codesign -fs - ${app}`.quiet();
  await $`codesign --verify --strict --deep ${app}`.quiet();
}
