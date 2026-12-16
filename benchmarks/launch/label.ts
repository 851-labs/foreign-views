import { strict as assert } from "node:assert";
import type { WindowInfo } from "../windows/build";

export type Ink = { x: number; y: number; width: number; height: number; count: number; hash: string };
type Sample = { requestedAt: number; returnedAt: number; ink?: Ink };

export interface Observation {
  start: number;
  info: WindowInfo;
  samples: Sample[];
  firstMatch: number;
}

// During window opening, the glyphs can move or scale slightly between
// samples. Separate a plausible label from the verified, stable glyph mask.
function looksLikeLabel(ink: Ink | undefined, scale: number): ink is Ink {
  if (!ink) return false;
  const { width, height, x, y, count } = ink;
  return width / scale > 145 && width / scale < 210 && height / scale > 20 && height / scale < 38 &&
    Math.abs((x + width / 2) / scale - 640) <= 16 && Math.abs((y + height / 2) / scale - 360) <= 16 &&
    count / (scale * scale) > 700 && count / (scale * scale) < 2200;
}

export function measureLabel(trial: Observation, reference?: Ink) {
  const { samples, firstMatch, info: { scale, tickMs, keyAt } } = trial;
  assert(Number.isInteger(firstMatch) && firstMatch >= 0 && firstMatch === samples.length - 3);
  let prev = keyAt;
  for (const sample of samples) {
    assert(sample.requestedAt >= prev && sample.returnedAt > sample.requestedAt);
    prev = sample.returnedAt;
  }

  const matched = samples[firstMatch];
  const ink = matched.ink;
  assert(looksLikeLabel(ink, scale));
  assert(Math.abs((ink.x + ink.width / 2) / scale - 640) <= 3);
  assert(Math.abs((ink.y + ink.height / 2) / scale - 360) <= 5);
  for (const sample of samples.slice(firstMatch + 1)) assert.deepEqual(sample.ink, ink);
  if (reference) assert.deepEqual(ink, reference, "Rendered ink differs from the SwiftUI reference");

  const firstInk = samples.findIndex(sample => looksLikeLabel(sample.ink, scale));
  return {
    firstInk,
    firstInkMs: (samples[firstInk].returnedAt - trial.start) * tickMs,
    textMs: (matched.returnedAt - trial.start) * tickMs,
  };
}
