import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";
import { createCatalog, initialCamera, parameters, particleBuffer } from "../apps/relay/simulation";
import { world } from "../apps/relay/world";
import { looks, uniforms } from "../apps/lumen/model";

const scenes = looks.map((look, i) => ({
  name: "lumen-" + i, file: resolve("apps/lumen/silk.metal"),
  width: 1440, height: 1360, time: 0.8, values: [...uniforms(i, look, { x: 0.5, y: 0.5 }, 0)],
}));
await mkdir(".build/frames", { recursive: true });
const texture = resolve(".build/frames/land.r8");
await Bun.write(texture, world.pixels);
const globes = [1000,10000].map(n => {
  const fleet = createCatalog(n);
  return { name: "relay-" + n, file: resolve("apps/relay/orbit.metal"), width: 1580, height: 1040,
    time: 90, values: parameters(fleet[0], initialCamera, true, n),
    texture, texWidth: world.width, texHeight: world.height, particles: [...particleBuffer(fleet)] };
});
await Bun.write(".build/frames/manifest.json", JSON.stringify([...scenes, ...globes]));
