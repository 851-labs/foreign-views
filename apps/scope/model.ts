export const knots = [
  ["Trefoil", 2, 3], ["Cinquefoil", 2, 5], ["Septa", 2, 7], ["Helix", 3, 4],
  ["Quintet", 3, 5], ["Rose", 3, 8], ["Solstice", 4, 5], ["Petal", 4, 7],
  ["Crown", 5, 7], ["Halo", 5, 9], ["Heliotrope", 7, 8], ["Orbit", 1, 3],
  ["Wreath", 6, 7], ["Spiral", 1, 5], ["Blossom", 5, 8], ["Rotor", 3, 7],
] as const;
export const colors = ["Iris", "Ember", "Tide"];
export const startWidth = 0.64;

/** Two passes over the same strands. A soft halo is drawn behind each sharp line. */
export function strands(samples = 4096, lines = 19) {
  const buffer = new Float32Array(2 * lines * samples * 4);
  let i = 0;
  for (const pass of [0, 1]) {
    for (let strand = 0; strand < lines; strand++) {
      for (let j = 0; j < samples; j++) {
        buffer[i++] = j / samples * Math.PI * 2;
        buffer[i++] = (strand / (lines - 1) - 0.5) * 2;
        buffer[i++] = pass;
        buffer[i++] = (j % 64) / 64;
      }
    }
  }
  return buffer;
}

export function parameters(index: number, width: number, palette: number, grid: boolean, rgb = 0xaad3ff) {
  const [,p,q] = knots[index];
  return [p, q, width, palette, grid ? 1 : 0, -0.18, 0.32,
    ((rgb >> 16) & 255) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255];
}
