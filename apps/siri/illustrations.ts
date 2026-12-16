// Small, original PNG illustrations bundled as data URLs. The same values
// work in a compiled .app and in the in-memory dev bundle without file I/O.
import art from "./artwork.json" with { type: "json" };
export const thumbnails = { code: art.code, meadow: art.meadow };
export const mapIcon = art.map;
export const route = art.route;
