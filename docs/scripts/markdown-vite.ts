import type { Plugin } from "vite";

// Only registered pages are eligible. Never turn an arbitrary request path
// into a filesystem read or change the response type of an HTML route.
export function markdownPlugin(files: () => Record<string, string>): Plugin {
  return {
    name: "foreign-views-markdown",
    generateBundle() {
      if (this.environment.name !== "client") return;
      for (const [url, source] of Object.entries(files())) {
        this.emitFile({ type: "asset", fileName: url.slice(1), source });
      }
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split("?", 1)[0];
        if (!path?.endsWith(".md") || (req.method !== "GET" && req.method !== "HEAD")) return next();
        const text = files()[path];
        if (text === undefined) return next();
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.setHeader("Content-Disposition", "inline");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Content-Length", Buffer.byteLength(text));
        res.end(req.method === "HEAD" ? undefined : text);
      });
    },
  };
}
