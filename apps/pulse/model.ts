import type { Clock } from "@foreign-views/core";

// The score is shared. Each renderer owns its own state and clock.
export interface PulseProps { clock?: Clock }
export const windowSize = {
  width: 826, height: 446, minWidth: 710, minHeight: 432,
  appearance: "dark", background: 0x131417,
} as const;

export const ink = 0xf4f5f7, muted = 0xa5a9b2, pad = 0x2c2e34, accent = 0xadf5cf;
export const tracks = [
  { name: "Coral", color: 0xff836f, score: "x...x...x...x..." },
  { name: "Gold",  color: 0xfec96d, score: "..x...xx..x...x." },
  { name: "Mint",  color: 0x63debb, score: "x.x.x.x.x.x.x.x." },
  { name: "Iris",  color: 0xaf9bfd, score: ".x..xx...x.xx..x" },
] as const;

export type PadProps = {
  row: number; column: number; on: boolean; current: boolean; playing: boolean;
  toggle: (row: number, column: number) => void;
};

export const beats = [[0,1,2,3], [4,5,6,7], [8,9,10,11], [12,13,14,15]];
export const initialTempo = 108;
export const stepDuration = (tempo: number) => 60_000 / tempo / 4;
export const advance = (step: number) => (step + 1) % 16;
export const stepNumber = (step: number) => String(step + 1).padStart(2, "0");

export function initialPattern() {
  return tracks.map(({ score }) => ({ muted: false, pads: [...score].map(note => note === "x") }));
}

type Pattern = ReturnType<typeof initialPattern>;

export function editPattern(rows: Pattern, action: "Shift" | "Clear") {
  return rows.map(({ muted, pads }) => ({
    muted, pads: action === "Shift" ? [pads[pads.length - 1], ...pads.slice(0, -1)] : pads.map(() => false),
  }));
}

export function countPads(rows: Pattern) {
  const count = rows.reduce((sum, row) => sum + (row.muted ? 0 : row.pads.filter(Boolean).length), 0);
  return count === 1 ? "1 active pad" : `${count} active pads`;
}
