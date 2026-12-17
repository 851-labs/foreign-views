import { resolve, dirname } from "node:path";
import { mkdir, rename, rm } from "node:fs/promises";
import { parseArgs } from "node:util";
import { exitReason, testWindowEnv, visibleTests } from "./check/verification";

const { positionals, values } = parseArgs({
  args: process.argv.slice(2), allowPositionals: true,
  options: { help: { type: "boolean", short: "h" } },
});
const usage = "bun run snapshot [demo | entry.tsx | entry.ts] [file.png]";
if (values.help) {
  console.log(usage + "\n\nSave an offscreen preview. Defaults to Pulse in .build/snapshots/pulse.png.");
  process.exit(0);
}
if (positionals.length > 2) throw Error("Expected " + usage);

// Run the regular renderer in a disposable process. The debug host writes a
// PNG of its own NSWindow after the first successful native commit.
const [entry = "pulse", file = ".build/snapshots/" + entry.replaceAll("/", "-") + ".png"] = positionals;
if (!file.endsWith(".png")) throw Error("Choose a .png output");
const output = resolve(file);
await mkdir(dirname(output), { recursive: true });
const pending = output + "." + crypto.randomUUID() + ".png";
const swift = entry === "swatchbook";
if (swift) await Bun.$`bun run build swatchbook --preview`;
const command = swift ? [resolve(".build/preview/Swatchbook.app/Contents/MacOS/Swatchbook")]
  : [process.execPath, "tools/cli/dev.ts", entry];
const child = Bun.spawn(command, {
  env: testWindowEnv({ FOREIGN_VIEWS_TRACE: "", FOREIGN_VIEWS_INSPECT: "0", FOREIGN_VIEWS_SNAPSHOT: pending }),
  stdout: "inherit", stderr: "inherit",
});
try {
  // A clean checkout may compile the native host and the app's Swift modules
  // before the first commit starts the requested delay.
  const deadline = Date.now() + 90_000 + Math.max(0, Math.min(60, Number(process.env.FOREIGN_VIEWS_SNAPSHOT_DELAY) || 0)) * 1000;
  while (true) {
    // The host may have published its PNG immediately before exiting.
    const reason = exitReason(child);
    if (await Bun.file(pending).exists()) break;
    if (reason) throw Error("No snapshot for " + entry + " (" + reason + ")");
    if (Date.now() > deadline) throw Error("No snapshot for " + entry + " (timed out)");
    await Bun.sleep(50);
  }
  await rename(pending, output);
  console.log(visibleTests() ? "Saved window" : "Saved offscreen preview", output);
} finally {
  if (!exitReason(child)) child.kill("SIGTERM");
  const timeout = setTimeout(() => { if (!exitReason(child)) child.kill("SIGKILL"); }, 3000);
  try {
    await child.exited;
  } finally {
    clearTimeout(timeout);
    await rm(pending, { force: true });
  }
}
