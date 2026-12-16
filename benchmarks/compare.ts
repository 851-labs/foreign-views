import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { cpus } from "node:os";
import { input, pulseApps, snapshot, type App } from "./compare-apps";

type Pair = Awaited<ReturnType<typeof pulseApps>>;
export const warmups = 64, samples = 256;
type Workload = { operation: string; steps: [label: string, tempo?: number][] };
const workloads: Workload[] = [
  { operation: "Mount", steps: [] },
  { operation: "Toggle pad", steps: [["Coral step 1"]] },
  { operation: "Mute / unmute", steps: [["Mute Mint"], ["Unmute Mint"]] },
  { operation: "Tempo", steps: [["Tempo", 144], ["Tempo", 108]] },
  { operation: "Move cursor", steps: [["Jump to step 5"], ["Jump to step 1"]] },
  { operation: "Shift pattern", steps: [["Shift"]] },
];

// Resolve the control and prepare the native event outside the timed region.
function prepare(app: App, { steps }: Workload, i: number) {
  if (!steps.length) return app.mount;
  const events = [input(app.tree, ...steps[i % steps.length])];
  return () => app.dispatch(events);
}

function time(task: Workload, renderers: Pair) {
  const runs = renderers.map(() => [] as number[]);
  const fresh = () => renderers.map(r => r.create(() => {}));
  const mounted = task.steps.length ? fresh() : undefined;
  try {
    mounted?.forEach(app => app.mount());
    for (let i = 0; i < warmups + samples; i++) {
      const pair = mounted ?? fresh();
      // Reverse the order each cycle so both run first on every step equally.
      const first = (i + Math.floor(i / 16)) % 2;
      for (const index of [first, 1 - first]) {
        const action = prepare(pair[index], task, i);
        const start = performance.now();
        action();
        const elapsed = performance.now() - start;
        if (i >= warmups) runs[index].push(elapsed);
      }
      if (!mounted) pair.forEach(app => app.unmount());
    }
  } finally {
    mounted?.forEach(app => app.unmount());
  }
  return runs.map(run => {
    run.sort((a, b) => a - b);
    return { medianMs: (run[samples / 2 - 1] + run[samples / 2]) / 2, p95Ms: run[Math.ceil(.95 * samples) - 1] };
  });
}

// Replay a full 16-step cycle on separately instrumented roots. Count nodes
// checked before diffing, then commands, properties and bytes actually sent.
function probe(task: Workload, renderers: Pair) {
  const count = task.steps.length ? 16 : 1;
  const totals = renderers.map(() => ({ checks: 0, packets: 0, commands: 0, properties: 0, bytes: 0 }));
  const pair = renderers.map((r, i) => {
    const total = totals[i];
    const app = r.create(bytes => { total.bytes += bytes.length; });
    if (task.steps.length) {
      app.mount();
      total.bytes = 0;
      const flush = app.tree.flush.bind(app.tree);
      app.tree.flush = () => {
        total.checks += app.tree.changed.size;
        flush();
      };
    }
    app.tree.onCommit = stats => {
      total.packets++;
      total.commands += stats.commands;
      total.properties += stats.properties;
    };
    return app;
  });
  try {
    for (let i = 0; i < count; i++) {
      pair.forEach((app, index) => {
        const before = totals[index].bytes;
        prepare(app, task, i)();
        assert(totals[index].bytes > before, renderers[index].name + " emitted no update for " + task.operation);
      });
      assert.deepStrictEqual(snapshot(pair[0].tree.root), snapshot(pair[1].tree.root));
    }
    return totals.map((t, i) => ({
      nodes: pair[i].tree.mounted.size - 1, checks: task.steps.length ? t.checks / count : null,
      packets: t.packets / count, commands: t.commands / count,
      properties: t.properties / count, bytes: t.bytes / count,
    }));
  } finally {
    pair.forEach(app => app.unmount());
  }
}

export function compare(renderers: Pair) {
  if (process.env.NODE_ENV !== "production" || renderers.length !== 2)
    throw Error("Compare a pair of production runtimes");
  const timings = workloads.map(task => time(task, renderers));
  return workloads.flatMap((task, i) => {
    const work = probe(task, renderers);
    return renderers.map((r, j) => ({ operation: task.operation, renderer: r.name, ...timings[i][j], ...work[j] }));
  });
}

export const environment = { cpu: cpus()[0].model, arch: process.arch, bun: Bun.version,
  react: require("react").version, solid: require("solid-js/package.json").version };
if (import.meta.main) {
  const results = compare(await pulseApps());
  const dir = ".build/bench";
  await mkdir(dir, { recursive: true });
  await Bun.write(dir + "/comparison.json", JSON.stringify({ environment, warmups, samples, results }, null, 2) + "\n");
  console.log("Pulse, production JS through packet encoding. Excludes FFI, SwiftUI and display.");
  console.log("Per action. Checks count host nodes considered for a patch. See docs/comparison.md.");
  console.table(results.map(r => ({ ...r, medianMs: +r.medianMs.toFixed(5), p95Ms: +r.p95Ms.toFixed(5) })));
}
