// Bun's default "node" condition selects the server runtime. All compiled
// components, the renderer and refresh must share this one client graph.
const runtime: typeof import("solid-js") = process.env.NODE_ENV === "production"
  ? require("solid-js/dist/solid.js")
  : require("solid-js/dist/dev.js");
export = runtime;
