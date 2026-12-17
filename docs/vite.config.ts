import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { markdownPlugin } from "./scripts/markdown-vite.ts";
import { origin, pathOf } from "./src/site.ts";

let markdown: Record<string, string> | undefined;
function indexDocumentation() {
  execFileSync("bun", ["scripts/prepare.ts"], { stdio: "inherit" });
  markdown = undefined;
}

const { metadata } = JSON.parse(readFileSync("src/generated/navigation.json", "utf-8"));

export default defineConfig({
  build: { assetsInlineLimit: 0 },
  plugins: [
    {
      name: "foreign-views-docs",
      handleHotUpdate({ file }) {
        if (/\/docs\/(?:src\/(?:apps-data|guides|components|reference|markdown|site)|library|reference|scripts\/(?:content|reference|markdown|search-aliases))[/.]/.test(file)) indexDocumentation();
      },
    },
    markdownPlugin(() => markdown ??= JSON.parse(readFileSync("../.build/docs-markdown.json", "utf8"))),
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
