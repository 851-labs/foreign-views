import { dlopen } from "bun:ffi";
import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { $ } from "bun";
import { launch } from "@foreign-views/appkit";
import { openWindow } from "./loop-window";
import { testWindowEnv, visibleTests } from "../verification";

const probeSource = join(import.meta.dir, "VerifyLoop.swift");
const mode = process.argv[2];
if (mode) {
  const worker = mode !== "direct";
  if (Bun.isMainThread && (mode === "worker" || mode === "direct" || mode === "blocked")) {
    const probe = dlopen(process.argv[3], { verify_loop: { args: ["i32"], returns: "void" } });
    probe.symbols.verify_loop(+worker);
  }
  const open = () => {
    const win = openWindow();
    if (mode === "blocked") setTimeout(() => Bun.sleepSync(8_000), 220);
    if (mode === "term") setTimeout(() => process.kill(process.pid, "SIGTERM"), 740);
    if (mode === "exit") setTimeout(() => process.exit(37), 740);
    return win;
  };
  if (worker) launch(open);
  else open();
} else {
  await mkdir(".build", { recursive: true });
  const dir = await mkdtemp(resolve(".build/loop-"));
  try {
    const lib = join(dir, "Probe.dylib");
    await $`xcrun --sdk macosx swiftc -swift-version 6 -emit-library ${probeSource} -o ${lib}`;
    // Sign outside cloud-synced checkouts. Finder may attach metadata to
    // .app directories there between staging and codesign.
    const bundle = await mkdtemp(join(tmpdir(), "fv-loop-"));
    try {
      await verifyVariants(lib, await buildTestWindow(dir, bundle));
    } finally { await rm(bundle, { recursive: true, force: true }); }
  } finally { await rm(dir, { recursive: true, force: true }); }
}

async function verifyVariants(lib: string, app: string) {
  for (const variant of ["worker", "direct", "jsc", "exit", "term", "blocked"]) {
    const actions = variant === "blocked" ? ["blocked"] :
      variant === "exit" || variant === "term" ? ["close"] : ["close", "event", "task"];
    for (const action of actions) {
      const args = variant === "jsc" ? [app] : [process.execPath, import.meta.path, variant, lib];
      await check(args, variant, action);
    }
  }
  if (!visibleTests()) console.log("Offscreen · no activation, key window or visible host during edits");
}

async function check(command: string[], variant: string, action: string) {
  const child = Bun.spawn(command, {
    env: testWindowEnv({ FV_TEST_QUIT: action, FV_TEST_HOST: variant, FOREIGN_VIEWS_INSPECT: "0" }),
    stdout: "pipe", stderr: "pipe",
  });
  const timeout = setTimeout(() => child.kill("SIGKILL"), 14_000);
  try {
    const [code, stdout, stderr] = await Promise.all([
      child.exited, new Response(child.stdout).text(), new Response(child.stderr).text(),
    ]);
    const commits = stdout.split("\n").filter(line => line.startsWith("commit "))
      .map(line => JSON.parse(line.slice(7)).nodes);
    const detail = [variant, action, code, child.signalCode, stdout, stderr].join("\n");
    assert.equal(code, variant === "exit" ? 37 : 0, detail);
    if (!visibleTests() && variant !== "exit" && variant !== "term") {
      assert.match(stdout, /Verified offscreen window/, detail);
    }
    if (variant === "blocked") {
      assert.deepEqual(commits, [3], detail);
      assert.match(stderr, /worker did not finish before Quit/, detail);
      assert.match(stdout, /Verified termination/, detail);
      console.log("Unresponsive worker · bounded system Quit · native tree released");
    } else if (variant === "exit" || variant === "term") {
      assert.deepEqual(commits, variant === "exit" ? [3] : [3, 0], detail);
      console.log(variant, variant === "exit" ? "· worker exit status returned" : "· SIGTERM released the root");
    } else {
      assert.deepEqual(commits, [3, 3, 3, 3, 0], detail);
      assert.match(stdout, /Verified event loop/, detail);
      if (action !== "close") assert.match(stdout, /Verified termination/, detail);
      console.log(variant, action, "· single launch · three edits · selection preserved · root released");
    }
  } finally { clearTimeout(timeout); }
}

// Compile the same observer into a test-only JavaScriptCore executable.
async function buildTestWindow(dir: string, bundle: string) {
  const { buildWindowHost } = await import("../../cli/modules");
  const { bundleWindow } = await import("../../cli/embed");
  const { stageWindow } = await import("../../cli/release/bundle");
  const main = join(dir, "main.swift");
  await Bun.write(main, "import ForeignViewsEmbedded\n" + await Bun.file(probeSource).text()
    + "\nProbe.shared.install(worker: true)\nStandalone.run()\n");
  const host = await buildWindowHost(dir, pathToFileURL(main));
  const entry = join(dir, "main.ts");
  await Bun.write(entry, 'import { openWindow } from "../../tools/check/native/loop-window"; openWindow();');
  const app = join(bundle, "Loop.app"), contents = join(app, "Contents");
  const exe = join(contents, "MacOS/Loop");
  await mkdir(join(contents, "MacOS"), { recursive: true });
  await Bun.write(join(contents, "Info.plist"), (await Bun.file("Info.plist").text())
    .replaceAll("Foreign Views", "Loop").replace("local.foreign-views.demo", "local.foreign-views.loop-test"));
  await stageWindow(host, exe, contents, await bundleWindow(entry));
  await $`codesign -fs - ${app}`.quiet();
  return exe;
}
