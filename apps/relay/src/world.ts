import encoded from "./land.txt" with { type: "text" };

// Public-domain land polygons, rasterized once using tools/starters/coast.ts.
// Keep this typed array stable, so camera motion doesn't upload it again.
export const world = {
  width: 2048, height: 1024, pixels: new Uint8Array(Bun.gunzipSync(Buffer.from(encoded, "base64"))),
};
