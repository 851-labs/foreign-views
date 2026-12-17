// Optional, offline asset regeneration. Fetch the pinned public-domain Natural
// Earth 1:110m land polygons once. Only the small compressed mask is shipped.
import { createHash } from "node:crypto";
const source = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_110m_land.geojson";
const text = process.argv[2] ? await Bun.file(process.argv[2]).text() : await (await fetch(source)).text();
const digest = createHash("sha256").update(text).digest("hex");
if (digest !== "9e0729ee253ca7d7a5c4ae9395fb1902264c5377c52e224d13dd85010e2835d9")
  throw Error("Unexpected Natural Earth source");
type GeoJSON = { features: {geometry: {type: "Polygon"; coordinates: [number,number][][]}}[] };
const map: GeoJSON = JSON.parse(text);
const w = 2048, h = 1024, scale = 4;
const counts = new Uint8Array(w*h);
for (const {geometry} of map.features) {
  const rows = new Map<number, number[]>();
  for (const ring of geometry.coordinates) {
    const vertices = ring.map(([lon,lat]) => [(lon/360+.5)*w*scale, (.5-lat/180)*h*scale]);
    for (let i = 1; i < vertices.length; i++) {
      const [x,y] = vertices[i-1], [u,v] = vertices[i];
      // Intersections with horizontal scanlines at pixel centers. The
      // half-open interval assigns a shared vertex to one edge only.
      for (let j = Math.ceil(Math.min(y,v)-.5); j < Math.max(y,v)-.5; j++) {
        const row = rows.get(j) ?? [];
        row.push(x + (j+.5-y) * (u-x)/(v-y));
        rows.set(j,row);
      }
    }
  }
  for (const [y, row] of rows) {
    row.sort((a,b) => a-b);
    for (let j = 0; j < row.length; j+=2) {
      for (let x = Math.ceil(row[j]-.5); x < row[j+1]-.5; x++)
        counts[Math.floor(y/scale)*w+Math.floor(x/scale)]++;
    }
  }
}
const mask = counts.map(n => Math.min(255, Math.round(n*255/(scale*scale))));
const bytes = Bun.gzipSync(mask, { level: 9 });
await Bun.write("apps/relay/src/land.txt", Buffer.from(bytes).toString("base64") + "\n");
console.log("Wrote " + w + "×" + h + " land mask in " + bytes.length + " compressed bytes");
