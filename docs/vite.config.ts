import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { origin, pathOf } from "./src/site.ts";

function indexDocumentation() {
  execFileSync("bun", ["scripts/prepare.ts"], { stdio: "inherit" });
}

const { metadata } = JSON.parse(readFileSync("src/generated/navigation.json", "utf-8"));

export default defineConfig({
  build: { assetsInlineLimit: 0 },
  plugins: [
    {
      name: "foreign-views-docs",
      handleHotUpdate({ file }) {
        if (/\/docs\/(?:src\/(?:guides|components|reference)|library|reference|scripts\/reference)[/.]/.test(file)) indexDocumentation();
      },
    },
    tanstackStart({
      prerender: {
        enabled: true,
        autoStaticPathsDiscovery: false,
        crawlLinks: false,
        autoSubfolderIndex: false,
        failOnError: true,
      },
      pages: metadata.map(({ path }: { path: string }) => ({ path: pathOf(path) })),
      sitemap: { host: origin },
    }),
    react(),
  ],
});
