import { strict as assert } from "node:assert";
import { cpus } from "node:os";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import { buildModules } from "../../tools/cli/modules";
import { initialState, reduceMail, visible, correspondent } from "../../apps/mail/src/model";
import type { bridgeStats } from "@foreign-views/core";
import { requireDisplay } from "../../tools/check/verification";

requireDisplay("The Mail window benchmark");

type Host = "appkit" | "swiftui";
type Bridge = ReturnType<typeof bridgeStats>;
type Frame = { gapMs: number; budgetMs: number; submitMs: number; remainingMs: number };
type Trial = {
  host: Host; width: number; height: number; readyMs: number; maxRefreshHz: number;
  idleMs: number; idleCPUMs: number; startMiB: number; scrolledMiB: number; endMiB: number;
  visibleChecks: number; partialChecks: number; reusedCells: number; axSelections: number;
  steps: Frame[]; jumps: Frame[]; calibration: number[]; highlightMs: number[]; responseMs: number[]; keyTargetMs: number[];
  mount: Bridge; beforeScroll: Bridge; beforeKeys: Bridge; afterKeys: Bridge; total: Bridge;
};

function command(...cmd: string[]) {
  const result = Bun.spawnSync(cmd, { stderr: "inherit" });
  assert(result.success);
  return result.stdout.toString().trim();
}

function quantile(values: number[], p = 0.5) {
  assert(values.length && values.every(Number.isFinite));
  return values.toSorted((a, b) => a - b)[Math.ceil(values.length * p) - 1];
}
function median(values: number[]) {
  assert(values.length && values.every(Number.isFinite));
  const sorted = values.toSorted((a,b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
const round = (n: number) => +n.toFixed(3);

const rows = visible(reduceMail(initialState(), { type: "finishSync" }));
assert.equal(rows.length, 145);
const reference = JSON.stringify(rows.map(m => ({
  id: m.id, unread: m.unread, title: [correspondent(m), m.subject, m.folder + " - " + m.account, m.date].join(", "),
})));
const rounds = Number(process.argv.find(arg => arg.startsWith("--rounds="))?.split("=")[1] ?? "6");
assert(Number.isInteger(rounds) && rounds > 0 && rounds <= 100, "Use --rounds=1 through 100");
const frames = process.argv.includes("--frames");
const project = frames ? resolve(import.meta.dir, "frames") : import.meta.dir;
const library = await buildModules(project, "release");
assert(library);
const environment = {
  cpu: cpus()[0].model, arch: process.arch, bun: Bun.version, macOS: command("sw_vers", "-productVersion"),
  swift: command("swift", "--version").split("\n")[0],
  referenceHash: createHash("sha256").update(reference).digest("hex"),
};

function run<T extends { host: Host }>(host: Host): T {
  const file = resolve(project, "window.ts");
  const child = Bun.spawnSync([process.execPath, file, host], {
    env: { ...process.env, NODE_ENV: "production", FOREIGN_VIEWS_MAIL_REFERENCE: reference,
      FOREIGN_VIEWS_DEVELOPMENT_LIBRARY: library, FOREIGN_VIEWS_INSPECT: "0", FOREIGN_VIEWS_TRACE: "",
      FOREIGN_VIEWS_SNAPSHOT: "" },
    timeout: 45_000, stderr: "inherit",
  });
  assert(child.success, "Failed " + host + " · " + file + " · " + child.stdout.toString().slice(0, 300));
  const result = JSON.parse(child.stdout.toString().trim()) as T;
  assert.equal(result.host, host);
  return result;
}

function validate(t: Trial) {
  assert(t.width > 360 && t.height > 400 && t.visibleChecks > 1800 && t.partialChecks > 0);
  assert(t.reusedCells > 100 && t.axSelections === 2);
  assert.equal(t.calibration.length, 24);
  for (const frames of [t.steps, t.jumps]) {
    assert.equal(frames.length, 120);
    assert(frames.every(f => f.submitMs >= 0 && f.budgetMs > 0));
  }
  assert(t.idleMs > 900 && t.startMiB > 0);
  assert(t.highlightMs.length === 100 && t.responseMs.length === 100 && t.keyTargetMs.length === 100);
  assert(t.responseMs.every((response, i) => response >= t.highlightMs[i]));
  assert.equal(t.mount.commits, 1);
  assert.deepEqual(t.beforeScroll, t.beforeKeys, "Worker committed during scroll");
  assert.equal(t.afterKeys.commits - t.beforeKeys.commits, 100);
  assert.equal(t.afterKeys.commands - t.beforeKeys.commands, 200);
}

function summarize(trials: Trial[], host: Host) {
  const runs = trials.filter(t => t.host === host);
  const mid = (read: (t: Trial) => number) => round(median(runs.map(read)));
  const sum = (read: (t: Trial) => number) => runs.reduce((n,t) => n + read(t), 0);
  function duration(read: (t: Trial) => number[]) {
    return { median: mid(t => median(read(t))), p95: mid(t => quantile(read(t), 0.95)) };
  }
  function scrolling(key: "steps" | "jumps") {
    return {
      ...duration(t => t[key].map(f => f.submitMs)), samples: sum(t => t[key].length),
      late: sum(t => t[key].filter(f => f.remainingMs < 0).length),
      longGaps: sum(t => t[key].filter(f => f.gapMs > 1.5 * median(t.calibration)).length),
    };
  }
  return {
    host, displayHz: mid(t => 1000 / median(t.calibration)), readyMs: mid(t => t.readyMs),
    submitMountMs: mid(t => t.mount.nativeMs), mountBytes: mid(t => t.mount.bytes),
    idleCpuPct: mid(t => 100 * t.idleCPUMs / t.idleMs), startMiB: mid(t => t.startMiB),
    scrolledMiB: mid(t => t.scrolledMiB), endMiB: mid(t => t.endMiB),
    steps: scrolling("steps"), jumps: scrolling("jumps"),
    firstHighlightMs: mid(t => t.highlightMs[0]), firstResponseMs: mid(t => t.responseMs[0]),
    highlightMs: duration(t => t.highlightMs.slice(1)), responseMs: duration(t => t.responseMs.slice(1)),
    keyBytes: mid(t => (t.afterKeys.bytes - t.beforeKeys.bytes) / 100),
    nativePerKeyMs: mid(t => (t.afterKeys.nativeMs - t.beforeKeys.nativeMs) / 100),
    visibleChecks: sum(t => t.visibleChecks), partialChecks: sum(t => t.partialChecks),
    reuseObservations: sum(t => t.reusedCells), axSelections: sum(t => t.axSelections),
  };
}

const hosts: Host[] = ["appkit", "swiftui"];
function pairs<T extends { host: Host }>(check: (t: T) => string) {
  const trials: T[] = [];
  for (let index = 0; index < rounds; index++) {
    for (const host of index % 2 === 0 ? hosts : hosts.toReversed()) {
      const t = run<T>(host);
      console.log("Pair", index + 1, host, "·", check(t));
      trials.push(t);
    }
  }
  return trials;
}

type Observations = {
  host: Host; firstContentMs: number; keyMs: number[]; maximumHz: number;
  scrollTargets: number[]; changedFrames: number[];
};
const gaps = (times: number[]) => times.slice(1).map((value, i) => value - times[i]);

function observeFrames() {
  const trials = pairs<Observations>(t => {
    assert(t.firstContentMs > 0 && t.keyMs.length === 60 && t.keyMs.every(ms => ms > 0));
    assert(t.scrollTargets.length === 120 && t.changedFrames.length >= 2);
    assert(gaps(t.changedFrames).every(g => g > 0) && gaps(t.scrollTargets).every(g => g > 0));
    return "60 confirmed selections · " + t.changedFrames.length + " distinct scroll frames";
  });
  const summary = hosts.map(host => {
    const runs = trials.filter(t => t.host === host);
    const mid = (value: (t: Observations) => number) => round(median(runs.map(value)));
    return {
      host, displayHz: mid(t => 1000 / median(gaps(t.scrollTargets))), firstContentMs: mid(t => t.firstContentMs),
      firstKeyMs: mid(t => t.keyMs[0]), keyMedianMs: mid(t => median(t.keyMs.slice(1))),
      keyP95Ms: mid(t => quantile(t.keyMs.slice(1), .95)), distinctFrames: mid(t => t.changedFrames.length),
      scrollGapP95Ms: mid(t => quantile(gaps(t.changedFrames), .95)),
      maxGapMs: round(Math.max(...runs.flatMap(t => gaps(t.changedFrames)))),
      longGaps: runs.reduce((sum,t) => sum + gaps(t.changedFrames).filter(g => g > 1.5 * median(gaps(t.scrollTargets))).length, 0),
      totalGaps: runs.reduce((sum,t) => sum + t.changedFrames.length - 1, 0),
    };
  });
  console.log("Window-server frame observations, in milliseconds. Each pass observes only its own window.");
  console.table(summary);
  return { summary, trials };
}

function measureSubmissions() {
  const trials = pairs<Trial>(t => {
    validate(t);
    return t.width + " × " + t.height + " · " + t.visibleChecks + " visible cells · no scroll commits";
  });
  for (const t of trials) assert.deepEqual([t.width, t.height], [trials[0].width, trials[0].height], "Mismatched viewports");
  const summary = hosts.map(host => summarize(trials, host));
  console.log("Times through display submission, in milliseconds. Median of per-process statistics.");
  console.table(summary.map(t => ({ host: t.host, ready: t.readyMs, idlePct: t.idleCpuPct, MiB: t.startMiB,
    stepP95: t.steps.p95, jumpP95: t.jumps.p95, highlightP95: t.highlightMs.p95, responseP95: t.responseMs.p95 })));
  return { summary, trials };
}

const result = frames ? observeFrames() : measureSubmissions();
const output = resolve(import.meta.dir, "../../.build/bench", frames ? "mail-frames.json" : "mail.json");
await Bun.write(output, JSON.stringify({ environment, rounds, ...result }, null, 2) + "\n");
console.log(output);
