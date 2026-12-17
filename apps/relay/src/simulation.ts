// Entirely synthetic. A circular orbit model shared with orbit.metal keeps
// native readouts and the GPU animation on the same simulated timeline.
const R = 6371, mu = 398600.44, turn = 2*Math.PI, day = 86164;
export const counts = [1000, 5000, 10000];
export const networks = ["Atlas", "Lyra", "Vega", "Nova", "Zenith", "Echo", "Iris", "Orion"];
export type Satellite = {
  id: number; name: string; altitude: number; velocity: number; period: number;
  // [radius in Earth radii, inclination, ascending node angle, starting phase]
  orbit: [number, number, number, number];
};
export type Camera = { yaw: number; pitch: number; zoom: number };
export const initialCamera = { yaw: 0.23, pitch: 0.36, zoom: 1 };

function random(index: number) {
  let t = Math.imul(index ^ 0x373b54f1, 0x7feb352d);
  t = Math.imul(t ^ t >>> 15, 0x846ca68b);
  return ((t ^ t >>> 16) >>> 0) / 4294967296;
}
export function satellite(id: number): Satellite {
  const altitude = id === 0 ? 550 : 330 + Math.round(1190 * random(id*4));
  const radius = R + altitude;
  const velocity = Math.sqrt(mu/radius);
  const period = turn*radius/velocity;
  const inclination = id === 0 ? 0.94 : 0.14 + random(id*4+1) * 1.57;
  const node = id === 0 ? -0.87 : random(id*4+2)*turn;
  const phase = id === 0 ? 0.33 : random(id*4+3)*turn;
  const prefix = networks[id % networks.length];
  return { id, name: prefix + "-" + String(1+Math.floor(id/networks.length)).padStart(3, "0"),
    altitude, velocity, period, orbit: [radius/R, inclination, node, phase] };
}

export function createCatalog(n: number) {
  return Array.from({ length: n }, (_, i) => satellite(i));
}

export function particleBuffer(catalog: Satellite[]) {
  const data = new Float32Array(catalog.length*4);
  catalog.forEach(({orbit}, i) => data.set(orbit, i*4));
  return data;
}

export function coordinates(object: Satellite, time: number) {
  const [,i,node,offset] = object.orbit;
  const a = offset + time*turn/object.period;
  const pitch = Math.asin(Math.sin(i)*Math.sin(a));
  const lon = node - turn*time/day + Math.atan2(Math.cos(i)*Math.sin(a), Math.cos(a));
  return { pitch, yaw: Math.atan2(Math.sin(lon), Math.cos(lon)) };
}

export function parameters(object: Satellite, camera: Camera, grid: boolean, n: number) {
  return [...object.orbit, object.id, camera.yaw, camera.pitch, Number(grid), camera.zoom, n];
}

export type Sort = "Catalog" | "Altitude" | "Name";
export const sorts: Sort[] = ["Catalog", "Altitude", "Name"];

export function filtered(catalog: Satellite[], query: string, sort: Sort, pinned?: ReadonlySet<number>) {
  const text = query.toLowerCase().trim();
  if (!text && sort === "Catalog" && !pinned) return catalog;
  const rows = catalog.filter(s => (!pinned || pinned.has(s.id)) &&
    (!text || s.name.toLowerCase().includes(text) || String(s.altitude) === text));
  if (sort === "Altitude") rows.sort((a,b) => b.altitude-a.altitude || a.id-b.id);
  if (sort === "Name") rows.sort((a,b) => a.name < b.name ? -1 : a.name === b.name ? 0 : 1);
  return rows;
}

// Synthetic telemetry with a repeatable oscillation and short-scale variation.
export type Channel = "Signal" | "Power";
export function sample(id: number, seconds: number, channel: Channel) {
  const t = seconds/60;
  const phase = id*23.12;
  return channel === "Signal"
    ? -86 + 8*Math.sin(phase+.34*t) + 4*Math.sin(.52*t+2*phase) + 1.6*Math.sin(3.2*t+.7*phase) + Math.cos(6.1*t)
    : 73 + 16*Math.cos(.175*t+.9*phase) + 4*Math.sin(.35*t+phase) + Math.sin(1.08*t+phase);
}
export function series(id: number, now: number, channel: Channel, minutes: number) {
  return Array.from({length:121}, (_,i) => Math.round(10*sample(id, now - (120-i)*minutes*.5, channel))/10);
}
