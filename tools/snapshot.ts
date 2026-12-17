import { resolve, dirname } from "node:path";
import { mkdir, rename, rm } from "node:fs/promises";
import { testWindowEnv, visibleTests } from "./verification";

// Run the regular renderer in a disposable process. The debug host writes a
// PNG of its own NSWindow after the first successful native commit.
const [entry = "pulse", file = ".build/snapshots/" + entry.replaceAll("/", "-") + ".png"] = process.argv.slice(2);
if (!file.endsWith(".png")) throw Error("Choose a .png output");
const output = resolve(file);
await mkdir(dirname(output), { recursive: true });
const pending = output + "." + crypto.randomUUID() + ".png";
const swift = entry === "swatchbook";
if (swift) await Bun.$`bun run build swatchbook --preview`;
const command = swift ? [resolve(".build/preview/Swatchbook.app/Contents/MacOS/Swatchbook")]
  : [process.execPath, "tools/dev.ts", entry];
const child = Bun.spawn(command, {
  env: testWindowEnv({ FOREIGN_VIEWS_TRACE: "", FOREIGN_VIEWS_INSPECT: "0", FOREIGN_VIEWS_SNAPSHOT: pending }),
  stdout: "inherit", stderr: "inherit",
});
try {
  // A clean checkout may compile the native host and the app's Swift modules
  // before the first commit starts the requested delay.
  const deadline = Date.now() + 90_000 + Math.max(0, Math.min(60, Number(process.env.FOREIGN_VIEWS_SNAPSHOT_DELAY) || 0)) * 1000;
  while (!(await Bun.file(pending).exists())) {
    if (Date.now() > deadline || child.exitCode != null) throw Error("No snapshot for " + entry);
    await Bun.sleep(50);
  }
  await rename(pending, output);
  console.log(visibleTests() ? "Saved window" : "Saved offscreen preview", output);
} finally {
  if (child.exitCode == null) child.kill("SIGTERM");
  const timeout = setTimeout(() => child.kill("SIGKILL"), 3000);
  await child.exited;
  clearTimeout(timeout);
  await rm(pending, { force: true });
}
