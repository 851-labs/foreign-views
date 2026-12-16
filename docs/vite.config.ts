import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { origin, pathOf } from "./src/site.ts";

function indexGuides() {
  execFileSync("bun", ["scripts/prepare.ts"], { stdio: "inherit" });
}

indexGuides();
const { metadata } = JSON.parse(readFileSync("src/generated/navigation.json", "utf-8"));

export default defineConfig({
  build: { assetsInlineLimit: 0 },
  plugins: [
    {
      name: "foreign-views-guides",
      handleHotUpdate({ file }) {
        if (/\/src\/(guides|components)[/.]/.test(file)) indexGuides();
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
      pages: metadata.map(({ id }: { id: string }) => ({ path: pathOf(id) })),
      sitemap: { host: origin },
    }),
    react(),
  ],
});
