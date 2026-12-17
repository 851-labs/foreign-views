// Each look has a spatial envelope, a palette and its own geometry.
export const palettes = [
  { name: "Solar flare", colors: [0x5125f5, 0xff387e, 0xff7335, 0xffecaf] },
  { name: "Lagoon", colors: [0x2337c7, 0x1d94ff, 0x1aefc1, 0xc7ffd3] },
  { name: "Ultraviolet", colors: [0x3120c5, 0x8643ff, 0xec68ed, 0xffd6f1] },
  { name: "Citrus", colors: [0x136960, 0x80be36, 0xd8ff51, 0xffb743] },
];
export const looks = [
  { name: "Silk drift", palette: 0, bend: 0.57, detail: 0.60, glow: 0.64, curve: [0.25,0.77,0.42,0.88,0.28] },
  { name: "Corona", palette: 2, bend: 0.42, detail: 0.36, glow: 0.77, curve: [0.18,0.42,0.91,0.26,0.18] },
  { name: "Tidal bloom", palette: 1, bend: 0.66, detail: 0.47, glow: 0.61, curve: [0.41,0.32,0.83,0.57,0.41] },
  { name: "Borealis", palette: 3, bend: 0.69, detail: 0.78, glow: 0.54, curve: [0.16,0.72,0.47,0.83,0.33] },
];
export type Look = typeof looks[number];

export function uniforms(mode: number, look: Look, focus: { x: number; y: number }, seed: number) {
  const colors = palettes[look.palette].colors.flatMap(rgb =>
    [rgb >> 16, (rgb >> 8) & 255, rgb & 255].map(c => c / 255));
  return new Float32Array([
    mode, look.bend, look.detail, look.glow, focus.x, focus.y, seed, ...look.curve, ...colors,
  ]);
}

export function readPoint(message: string): [number, number] | null {
  const [i, level, extra] = message.split(",");
  if (!i || !level || extra !== undefined) return null;
  const index = Number(i), value = Number(level);
  if (!Number.isInteger(index) || index < 0 || index > 4 || !Number.isFinite(value)) return null;
  return [index, Math.min(1, Math.max(0, value))];
}
