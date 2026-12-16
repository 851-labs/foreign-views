import { strict as assert } from "node:assert";

export const variants = ["swiftui", "react-jsc", "tauri", "solid-jsc", "electron", "react-bun", "solid-bun"] as const;
export type Variant = typeof variants[number];

export const labels: Record<Variant, string> = {
  swiftui: "SwiftUI",
  "react-jsc": "Foreign Views · React + JSC",
  "solid-jsc": "Foreign Views · Solid + JSC",
  "react-bun": "Foreign Views · React + Bun",
  "solid-bun": "Foreign Views · Solid + Bun",
  tauri: "Tauri",
  electron: "Electron",
};

export const before = "Light sequencer";
export const after = "Step sequencer v2";
export function edit(text: string) {
  assert.equal(text.split(before).length, 2, "Expected exactly one copy of the subtitle");
  assert(!text.includes(after));
  return text.replace(before, after);
}

// Over seven rounds every target occupies every position exactly once.
export function order(round: number): Variant[] {
  return variants.map((_, index) => variants[(index + round) % variants.length]);
}

export type Pair = {
  variant: Variant;
  appBytes: number;
  zipBytes: number;
  cleanMs: number;
  rebuildMs: number;
  editedBytes: number;
};

export function stats(values: number[]) {
  assert(values.length > 0 && values.every(v => Number.isFinite(v) && v > 0), "Invalid sample");
  const sorted = values.toSorted((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return { min: sorted[0], median, max: sorted.at(-1)! };
}

export function summarize(rounds: Pair[][]) {
  assert.equal(rounds.length, variants.length);
  for (const [i, round] of rounds.entries())
    assert.deepEqual(round.map(s => s.variant), order(i), "Missing or out-of-order sample");
  return variants.map(variant => {
    const rows = rounds.flat().filter(s => s.variant === variant);
    const field = (key: keyof Omit<Pair, "variant">) => stats(rows.map(row => row[key]));
    return {
      variant, label: labels[variant], n: rows.length, appBytes: field("appBytes"),
      zipBytes: field("zipBytes"), cleanMs: field("cleanMs"), rebuildMs: field("rebuildMs"),
    };
  });
}
