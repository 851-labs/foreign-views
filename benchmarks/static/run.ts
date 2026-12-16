import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
import { compare, environment, samples, warmups } from "../compare";
import { input, pulseApps, snapshot } from "../compare-apps";
import { withPulse } from "./compile";

const rounds = 7;
const median = (values: number[]) => values.toSorted((a,b) => a-b)[Math.floor(values.length / 2)];

await withPulse(async ([react, solid]) => {
  const load = async (v: "baseline" | "optimized") => pulseApps((await import(react[v])).default, solid[v]);
  const base = await load("baseline"), compiled = await load("optimized");
  const screens = [...base, ...compiled];
  const views = screens.map(r => r.create(() => {}));
  try {
    views.forEach(view => view.mount());
    const reference = snapshot(views[0].tree.root);
    const ids = views.map(v => [...v.tree.mounted.keys()]);
    const check = () => views.forEach((v, i) => {
      assert.deepEqual(snapshot(v.tree.root), snapshot(views[0].tree.root));
      assert.deepEqual([...v.tree.mounted.keys()], ids[i], "An edit remounted a view");
    });
    check();
    const edits: [string, number?][] = [];
    for (const track of ["Coral", "Gold", "Mint", "Iris"]) {
      for (let i = 1; i <= 16; i++) edits.push([track + " step " + i]);
      edits.push(["Mute " + track], ["Unmute " + track]);
    }
    for (let i = 1; i <= 16; i++) edits.push(["Jump to step " + i]);
    edits.push(["Tempo", 141.6], ["Play"], ["Pause"], ["Shift"], ["Clear"], ["Reset"]);
    for (const edit of edits) {
      for (const view of views) view.dispatch([input(view.tree, ...edit)]);
      check();
    }
    assert.deepEqual(snapshot(views[0].tree.root), reference);
    console.log("Equal markup and stable handles after", edits.length, "inputs per screen");
  } finally { views.forEach(view => view.unmount()); }

  const runs: { renderer: string; round: number; results: ReturnType<typeof compare> }[] = [];
  for (let round = 0; round < rounds; round++) {
    for (const i of round % 2 ? [1,0] : [0,1]) {
      const pair = [base[i], compiled[i]].map((screen, j) => ({ ...screen, name: j ? "static" : "baseline" }));
      if (round % 2) pair.reverse();
      const results = compare(pair);
      for (let j = 0; j < results.length; j += 2) {
        const [a,b] = results.slice(j, j+2);
        for (const key of ["bytes", "commands", "packets", "properties", "nodes"] as const)
          assert.equal(a[key], b[key], a.operation + " " + key);
      }
      runs.push({ renderer: base[i].name, round, results });
    }
  }

  const summary = base.flatMap(({ name }) => {
    const results = runs.filter(r => r.renderer === name).flatMap(r => r.results);
    return [...new Set(results.map(r => r.operation))].map(operation => {
      const row = results.filter(r => r.operation === operation);
      const values = (variant: string, key: "medianMs" | "p95Ms") =>
        row.filter(r => r.renderer === variant).map(r => r[key]*1000);
      const a = values("baseline", "medianMs"), b = values("static", "medianMs");
      const delta = b.map((x,i) => 100*(x/a[i]-1));
      return { name, operation, baseline: median(a), static: median(b),
        p95Before: median(values("baseline","p95Ms")), p95After: median(values("static","p95Ms")),
        pairedPct: median(delta), faster: delta.filter(x => x < 0).length, bytes: row[0].bytes,
        checksBefore: row.find(r => r.renderer === "baseline")!.checks,
        checksAfter: row.find(r => r.renderer === "static")!.checks };
    });
  });
  const compiler = [react, solid].map(({ renderer, templates, hosts, compileMs }) => ({ renderer, templates, hosts, compileMs }));
  console.log("Production Pulse · microseconds · paired change below zero favors static ·", rounds, "rounds");
  console.table(compiler);
  console.table(summary.map(row => Object.fromEntries(Object.entries(row).map(([key,v]) =>
    [key, typeof v === "number" ? +v.toFixed(2) : v]))));
  await mkdir(".build/bench", { recursive: true });
  await Bun.write(".build/bench/static.json", JSON.stringify({
    environment, rounds, warmups, samples, compiler, summary, runs,
  }, null, 2) + "\n");
});
