# Foreign Views documentation

[Read the guides](https://foreign-views-docs.851.workers.dev/) or use the [SDK reference](sdk.md) here on GitHub.

The [site plan](site-plan.md) describes the proposed API reference, task guides and example finder. Track delivery in the [documentation roadmap](../ROADMAP.md#documentation).

## Run locally

From the repository root, install the locked workspace dependencies with Bun. Vite also uses Node.js. The site builds independently of Swift, Xcode and the macOS SDK.

```sh
bun install --frozen-lockfile --ignore-scripts
bun run docs:dev
```

Visit the local address printed by Vite. The first run generates route types, section links and the search index. These generated files stay out of Git.

| Command | Result |
| --- | --- |
| `bun run docs:build` | Prerenders the guides and sitemap, checks types, runs the search tests and validates the output. |
| `bun run docs:export` | Writes `.build/Foreign-Views-Docs.html` with its own search index, scripts, styles and images. Open it locally in a browser. |
| `bun run check:docs` | On macOS, checks repository links, type-checks the examples and exercises native windows offscreen. |

## Edit a guide

The [guide list](src/guides.ts) determines the sidebar, previous and next links and build targets. Each [guide](src/guides) exports a React component with an `article` ID matching its entry. The overview lives at `/`. Other guides use their ID as a path, such as [AppKit](https://foreign-views-docs.851.workers.dev/appkit).

Use a unique, stable `id` on every `h2`. The first paragraph supplies the page description. The [indexer](scripts/content.tsx) renders the components to derive the section list, search entries and image imports. A `GuideLink` can target any article, section or example by ID. The [TanStack Start route](src/routes/{-$guide}.tsx) resolves old bookmarks like `/#draft-solid` to `/refresh#draft-solid`. The [offline reader](src/offline.tsx) keeps the same content and controls with fragment links.

Use `Snippet` for a command or code block. Give a runnable example a unique `file` so the [native checks](../tools/verify-docs.ts) use the exact text the reader copies. Put screenshots in [media](media) and reference them with `Screenshot`. Vite fingerprints only the images used by the site.

## Publish to Cloudflare

Run `bun run docs:deploy` from the repository root with Wrangler authenticated to the 851 account. The command rebuilds and checks the site before deploying [the Worker](wrangler.jsonc). Only `docs/dist/client` is published. Cloudflare serves each guide as static HTML, redirects trailing slashes, and returns an HTTP 404 for missing pages. No running JavaScript server or API is required.

To check the live routes, anchors, snippets and asset contents against that build, run the following from the repository root.

```sh
bun docs/scripts/check.ts https://foreign-views-docs.851.workers.dev
```

Publishing is manual. The [site origin](src/site.ts) supplies canonical URLs and the sitemap. Update it if the public hostname changes.
