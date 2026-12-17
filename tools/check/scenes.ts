import { strands, parameters as knotParameters, startWidth } from "../../apps/scope/src/model";
import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";
import { createCatalog, initialCamera, parameters, particleBuffer } from "../../apps/relay/src/simulation";
import { world } from "../../apps/relay/src/world";
import { looks, uniforms } from "../../apps/lumen/src/model";

const checkout = resolve(import.meta.dir, "../..");
const scenes = looks.map((look, i) => ({
  name: "lumen-" + i, file: resolve(checkout, "apps/lumen/src/silk.metal"),
  width: 1440, height: 1360, time: 0.8, values: [...uniforms(i, look, { x: 0.5, y: 0.5 }, 0)],
}));
const frames = resolve(checkout, process.env.FV_NATIVE_FRAMES_DIR ?? ".build/frames");
await mkdir(frames, { recursive: true });
const texture = resolve(frames, "land.r8");
await Bun.write(texture, world.pixels);
const globes = [1000,10000].map(n => {
  const fleet = createCatalog(n);
  return { name: "relay-" + n, file: resolve(checkout, "apps/relay/src/orbit.metal"), width: 1580, height: 1040,
    time: 90, values: parameters(fleet[0], initialCamera, true, n),
    texture, texWidth: world.width, texHeight: world.height, particles: [...particleBuffer(fleet)] };
});
const scope = { name: "scope", file: resolve(checkout, "apps/scope/src/knot.metal"), width: 1512, height: 1300,
  time: 1, values: knotParameters(0, startWidth, 0, true), particles: [...strands()] };
await Bun.write(resolve(frames, "manifest.json"), JSON.stringify([...scenes, ...globes, scope]));
