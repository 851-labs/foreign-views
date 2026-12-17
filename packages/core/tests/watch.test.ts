import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, renameSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readSource, watchSources } from "@foreign-views/core/watch";
import { DirectoryWatches, isRetrySource } from "../src/watch-coordinator";

function project() {
  const dir = mkdtempSync(join(tmpdir(), "fv-watch-"));
  const entry = join(dir, "App.tsx");
  writeFileSync(entry, "first");
  return { dir, entry, [Symbol.dispose]() { rmSync(dir, { recursive: true }); } };
}

async function until(ready: () => boolean) {
  const deadline = performance.now() + 2500;
  while (!ready() && performance.now() < deadline) await Bun.sleep(15);
  expect(ready()).toBeTrue();
}

test("a rename during compilation queues the next version and byte-identical saves do not recompile", async () => {
  using app = project();
  const held = Promise.withResolvers<void>();
  const contents: string[] = [], failures: unknown[] = [];
  let inFlight = 0, peak = 0;
  const stop = watchSources(app.entry, "watch", async files => {
    peak = Math.max(++inFlight, peak);
    contents.push(await readSource(files, app.entry));
    if (contents.length === 1) await held.promise;
    inFlight--;
  }, error => failures.push(error));
  try {
    await until(() => contents.length === 1);
    const draft = join(app.dir, ".save");
    writeFileSync(draft, "second");
    renameSync(draft, app.entry);
    await Bun.sleep(200);
    expect(contents).toEqual(["first"]);
    held.resolve();
    await until(() => contents.length === 2);
    writeFileSync(app.entry, "second");
    writeFileSync(join(app.dir, "Other.ts"), "unrelated");
    await Bun.sleep(200);
    expect(contents).toEqual(["first", "second"]);
    expect(peak).toBe(1);
    expect(failures).toEqual([]);
  } finally { held.resolve(); stop(); }
});

test("a deleted import stays watched until a healthy build drops its directory", async () => {
  using app = project(), dep = project();
  const builds: string[] = [], failures: unknown[] = [];
  const stop = watchSources(app.entry, "watch", async files => {
    const source = await readSource(files, app.entry);
    builds.push(source === "single" ? source : await readSource(files, dep.entry));
  }, error => failures.push(error));
  try {
    await until(() => builds.length === 1);
    unlinkSync(dep.entry);
    await until(() => failures.length > 0);
    expect(failures[0]).toMatchObject({ code: "ENOENT" });
    writeFileSync(dep.entry, "restored");
    await until(() => builds.includes("restored"));
    writeFileSync(app.entry, "single");
    await until(() => builds.includes("single"));
    writeFileSync(dep.entry, "ignored");
    await Bun.sleep(200);
    expect(builds).toEqual(["first", "restored", "single"]);
  } finally { stop(); }
});

test("only source files outside generated directories can resolve failed imports", () => {
  for (const path of ["App.tsx", "lib/Code.js", "view.html", "shaders/main.metal", "a.json", "a.txt"])
    expect(isRetrySource(path)).toBeTrue();
  for (const path of ["log.bin", ".build/out.ts", "lib/.git/log.js", "nested/node_modules/foo/dep.tsx"])
    expect(isRetrySource(path)).toBeFalse();
});

test("failed resolution retries when a new source appears", async () => {
  using app = project();
  const absent = join(app.dir, "missing", "import.ts");
  const fallback = join(app.dir, "import.ts");
  const builds: string[] = [], errors: unknown[] = [];
  const stop = watchSources(app.entry, "watch", async files => {
    await readSource(files, app.entry);
    builds.push(await readSource(files, existsSync(fallback) ? fallback : absent));
  }, err => errors.push(err));
  try {
    await until(() => errors.length >= 2);
    expect(builds).toEqual([]);
    writeFileSync(fallback, "now resolves");
    await until(() => builds.length > 0);
    expect(builds).toEqual(["now resolves"]);
    // The compiler and the attempt to observe the absent folder both report.
    // A platform may deliver duplicate file events while the build is failing.
    expect(errors.length % 2).toBe(0);
    for (const error of errors) expect(error).toMatchObject({ code: "ENOENT" });
  } finally { stop(); }
});

test("a broken directory subscription reports once and can be replaced", () => {
  using app = project();
  const errors: unknown[] = [];
  const watches = new DirectoryWatches(() => {}, error => errors.push(error));
  try {
    const original = watches.observe(app.dir);
    expect(watches.observe(app.dir)).toBe(original);
    const failure = new Error("watch handle closed");
    original.emit("error", failure);
    expect(errors).toEqual([failure]);
    const replacement = watches.observe(app.dir);
    expect(replacement).not.toBe(original);
    original.emit("error", failure);
    expect(watches.observe(app.dir)).toBe(replacement);
    expect(errors).toEqual([failure]);
  } finally { watches.retain(new Set()); }
});

test("stopping invalidates a running reload and suppresses its late error", async () => {
  using app = project();
  const done = Promise.withResolvers<void>();
  let active!: () => boolean;
  const errors: unknown[] = [];
  const stop = watchSources(app.entry, "watch", async (_, current) => {
    active = current;
    return done.promise;
  }, error => errors.push(error));
  expect(active()).toBeTrue();
  stop();
  expect(active()).toBeFalse();
  done.reject(new Error("obsolete build"));
  await Bun.sleep(1);
  expect(errors).toEqual([]);
});
