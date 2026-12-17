import type { ApiPage } from "../../src/reference/model";
import { command } from "./command-entries";

export function docsPage(): ApiPage {
  return {
    path: "api/cli/docs", group: "Commands", title: "Documentation commands", source: "docs/package.json",
    summary: "Read the site locally, check a static build or export the offline reader. Publishing is a separate manual step.",
    context: ["SDK checkout", "Bun", "Node.js"],
    details: [
      "Install the locked workspace dependencies at the repository root. The portable site uses Bun and Node.js. Native snippet verification and Swift symbol regeneration use the Mac toolchain separately.",
      "Run the prefixed scripts from the checkout root. Inside `docs/`, drop the `docs:` prefix. The test command below runs directly inside that workspace.",
    ],
    links: [{ title: "Mac verification", id: "api-cli-checks--check-docs" }, { title: "Site workflow", source: "docs/README.md" }],
    sections: [
      { key: "read", title: "Preview and check locally", entries: [
        command({
          script: "docs:dev", source: "docs/package.json", effect: "Local server",
          summary: "Start Vite on 127.0.0.1 and regenerate navigation and search data.",
          note: "Visit the URL printed in the terminal. Stop with Control-C. If a page is missing, check its registry entry and restart after fixing generation errors.",
        }),
        command({
          script: "docs:build", source: "docs/package.json",
          summary: "Generate the reference, prerender the site, check types, run tests and validate the static output.",
          note: "Look in docs/dist/client for HTML, assets and the sitemap. For a broken link, correct the target ID in the source and repeat the build.",
        }),
        command({
          script: "docs:export", source: "docs/scripts/export.ts",
          summary: "Bundle the articles, reference, search data, styles and pictures into one offline HTML file.",
          note: "Open .build/Foreign-Views-Docs.html locally. If an image is missing, check that its source is registered and rerun the export.",
        }),
        command({
          script: "test", source: "docs/package.json", summary: "Run the documentation tests from inside the docs workspace.",
          note: "Read failures in the terminal and rerun after fixing the source. Use the full site build to validate the emitted HTML too.",
        }, "docs/"),
      ] },
      { key: "publish", title: "Release to Cloudflare", entries: [
        {
          key: "docs-deploy", name: "bun run docs:deploy", signature: "bun run docs:deploy", role: "Publishes",
          source: "docs/package.json", terms: ["docs:deploy", "Wrangler", "--dry-run", "Cloudflare"],
          summary: "Rebuild, verify and publish docs/dist/client to the production foreign-views-docs Worker.",
          details: [
            "The release command requires authorization to publish and Wrangler authentication for the 851 account. The production target is `foreign-views-docs.851.workers.dev`. Each upload also has a public version URL while Cloudflare retains it, even before it receives production traffic.",
            "To check packaging locally, use the dry run below. If validation fails, check the static build and asset directory before considering a release.",
          ],
          examples: [{ title: "SDK checkout · Local dry run", language: "sh", code: "bun run docs:build && (cd docs && ./node_modules/.bin/wrangler deploy --dry-run)",
            note: "Runs the pinned Wrangler checks against the built site and exits without uploading it." }],
          links: [{ title: "Worker and assets configuration", source: "docs/wrangler.jsonc" }, { title: "Canonical site address", source: "docs/src/site.ts" }],
        },
      ] },
    ],
  };
}
