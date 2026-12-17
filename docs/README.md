# Foreign Views documentation

[Your first app](https://foreign-views.lil.tech/) · [Reference](https://foreign-views.lil.tech/api) · [Examples](https://foreign-views.lil.tech/apps)

Start in **Guides** with a counter. Create it in [TypeScript with AppKit](https://foreign-views.lil.tech/#starter-appkit), [React](https://foreign-views.lil.tech/#starter-react) or [Solid](https://foreign-views.lil.tech/#starter-solid), change its button while the window stays open, run the test and build a signed app.

For a second exercise, try [Mail](https://foreign-views.lil.tech/apps#mail). [Sidebars & menus](https://foreign-views.lil.tech/mail#mail-target) explains how a right-click can mark one inbox as read while another mailbox stays selected. [SidebarItem](https://foreign-views.lil.tech/api/components/sidebar-item) documents the row’s props and callbacks. Use **⌘ K** or **Ctrl K** to search all three sections for a task, import or API member.

**View as Markdown** opens the page as plain text. Append `.md` to any page path, including [the homepage](https://foreign-views.lil.tech/.md) and [TextField](https://foreign-views.lil.tech/api/components/text-field.md). The single-file offline reader displays Markdown in a dialog so it works without a network connection.

**Copy page** includes the title, description and all code variants. On an individual example it copies just that app’s walkthrough. Open [`/apps.md`](https://foreign-views.lil.tech/apps.md) for all 13 examples. The copy button in a code block copies only the selected tab.

The [site plan](site-plan.md) records coverage and verification for each part of the SDK.

## Run locally

From the repository root, install the locked workspace dependencies with Bun. Vite also uses Node.js. The site builds independently of Swift, Xcode and the macOS SDK.

```sh
bun install --frozen-lockfile --ignore-scripts
bun run docs dev
```

Visit the local address printed by Vite. The first run generates route types, section links and the search index. These generated files stay out of Git.

| Command | Result |
| --- | --- |
| `bun run docs test` | Regenerates the reference and runs the docs tests without a production build. |
| `bun run docs build` | Generates the API and search index, emits HTML and Markdown for every page, builds the sitemap, checks types, runs the docs tests and verifies links and assets. |
| `bun run docs export` | Writes `.build/Foreign-Views-Docs.html` with its own search index, scripts, styles, Inter font and images. Open it locally in a browser. |
| `bun run check docs` | On macOS, checks repository links, type-checks the examples and exercises native windows offscreen. |

## Edit the navigation

| Section | Where to edit |
| --- | --- |
| Guides | Add the page ID, title and loader to the appropriate group in [guides.ts](src/guides.ts). The order also controls previous and next links. |
| Reference | Define [families](src/reference/groups.ts) and group detail pages by [task](src/reference/tasks.ts). In the same file, `packageGroups` orders toolkit and renderer entry points in the sidebar and package index. |
| Examples | Give each [app](src/apps-data.ts) a task, search terms, screenshot and links to its source and tests. Keep one entry per [launch target](../tools/cli/targets.ts). |

## Edit a guide

Each [guide](src/guides) exports a React component with an `article` ID matching its entry. **Your first app** has the ID `quickstart` and lives at `/`. Other guides use their ID with a final `-guide` removed. For example, `mail-guide` becomes [`/mail`](https://foreign-views.lil.tech/mail).

Use a unique, stable `id` on every `h2`. The first paragraph supplies the page description. The [indexer](scripts/content.tsx) renders the components to derive the section list, search entries and image imports. A `GuideLink` can target any article, section or example by ID. The [TanStack Start reader](src/reader.tsx) resolves guide and API routes from one catalog. The [offline reader](src/offline.tsx) keeps the same content and controls with fragment links.

Use `Snippet` for a command or code block. Give a runnable example a unique `file` so the [native checks](../tools/check/docs.ts) use the exact text the reader copies. For a partial example, use `<Snippet file="Mailboxes.tsx" excerpt>` and explain its location in the surrounding paragraph. For the Mail exercise, the [build script](library/prepare.ts) extracts JSX from the app and links to the same lines on GitHub. Put screenshots in [media](media) and reference them with `Screenshot`. Vite fingerprints only the images used by the site.

Use [Base UI](https://base-ui.com/) primitives for interactive controls. Import each primitive from its own `@base-ui/react` entry point. Keep links as anchors and use [Tabler icons](src/components/Icon.tsx) for actions. Use [Examples](src/components/Examples.tsx) for AppKit, React and Solid variants. [SnippetTabs](src/components/Snippet.tsx) places the renderer choices in the code header. The prerendered article, print view and page Markdown include all variants.

## Update the API reference

In **UI packages**, choose SwiftUI, AppKit or Metal, then the React or Solid entry for JSX. For example, `import { VStack } from "@foreign-views/swiftui/react"` comes from [SwiftUI for React](https://foreign-views.lil.tech/api/packages/swiftui/react). Use **Renderers & core** for launch functions, renderer hooks and the shared runtime. See [Choose an import](sdk.md#choose-an-import) for all six JSX entry points.

Run `bun docs/scripts/prepare.ts --coverage` at the checkout root to see the documented surfaces. The full inventory is generated at `docs/src/generated/coverage.json`. The [reference generator](scripts/reference/index.ts) combines declarations, [authored notes](scripts/reference/notes) and examples. Edit those inputs and run `bun run docs build`. The build runs `--check` to reject a second pass that would change the output.

For public Swift changes, [regenerate the symbol graphs on macOS](reference/swift/README.md) and review the diff. The portable build checks the snapshot against the current Swift sources.

## Verify the reader

After `bun run docs export`, run the [WebKit walkthrough](tests/Reader.swift) on a Mac. It uses a detached browser at desktop and phone widths with a temporary clipboard substitute. The desktop test switches the browser view from light to dark and back while the page is open. Your Mac’s appearance stays unchanged.

```sh
swift docs/tests/Reader.swift .build/Foreign-Views-Docs.html
```

The same test accepts a site origin. For a local preview, run `bun run docs build`, then start `./node_modules/.bin/wrangler dev --local --port 8796` inside `docs/`. In a second terminal at the checkout root, run these checks.

```sh
bun docs/scripts/check.ts http://127.0.0.1:8796
swift docs/tests/Reader.swift http://127.0.0.1:8796
```

## Publish to Cloudflare

Each push to `main` triggers Cloudflare Workers Builds through its GitHub integration. After the build and checks pass, Cloudflare publishes `docs/dist/client` to [foreign-views.lil.tech](https://foreign-views.lil.tech/). This runs without a GitHub Actions workflow.

The Worker serves static HTML, redirects trailing slashes and returns HTTP 404 for missing pages.

For a manual release, authenticate Wrangler to the 851 account and run `bun run docs deploy` from the repository root. This rebuilds and checks your local checkout before publishing it to [the production Worker](wrangler.jsonc).

Each upload gets a public [version URL](https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/), even before it receives production traffic. To open a past build, run `./node_modules/.bin/wrangler versions list` in `docs/` and prefix `foreign-views.851.workers.dev` with the first eight characters of the version ID and a hyphen. For example, the [original Overview](https://7b4beb70-foreign-views.851.workers.dev/) uses `7b4beb70`. The link works while Cloudflare retains the version.

To check the live routes, anchors, snippets and asset contents against that build, run the following from the repository root.

```sh
bun docs/scripts/check.ts https://foreign-views.lil.tech
```

The [site origin](src/site.ts) supplies canonical URLs and the sitemap. Keep it aligned with the [custom domain](wrangler.jsonc) when changing the public address.
