# A complete documentation site for Foreign Views

The [site](https://foreign-views-docs.851.workers.dev/) connects guides, member-level reference pages and tested examples. The [TanStack Start site and offline reader](README.md) share the articles, UI components and search data. Cloudflare serves the prerendered site.

[Current coverage](#current-coverage) · [Original audit](#original-audit) · [Delivery order](#delivery-order) · [Roadmap](../ROADMAP.md#documentation)

## Current coverage

The redesigned reader has 24 guides, seven reference indexes and 102 detail pages. [Quick start](https://foreign-views-docs.851.workers.dev/) uses the [actual context menu](../apps/mail/Mailboxes.tsx) from Mail. The [first project guide](https://foreign-views-docs.851.workers.dev/first-app) covers creating, testing and signing an app. The [app finder](https://foreign-views-docs.851.workers.dev/apps) covers all 13 demo directories.

| Reference | Detail pages | Source of truth |
| --- | ---: | --- |
| [Components](https://foreign-views-docs.851.workers.dev/api/components) | 29 | [28 built-in tags and shared styles](scripts/reference/components.ts) |
| [AppKit](https://foreign-views-docs.851.workers.dev/api/appkit) | 14 | [Native descriptors and constructor types](scripts/reference/appkit.ts) |
| [Packages](https://foreign-views-docs.851.workers.dev/api/packages) | 26 | [395 import entries across six TypeScript packages](scripts/reference/typescript.ts) |
| [Swift](https://foreign-views-docs.851.workers.dev/api/swift) | 26 | [123 declarations in two products](reference/swift/README.md) |
| [Commands](https://foreign-views-docs.851.workers.dev/api/cli) | 5 | [83 SDK and starter commands](scripts/reference/commands.ts) |
| [Configuration](https://foreign-views-docs.851.workers.dev/api/config) | 2 | [52 fields across the project and module manifests](scripts/reference/config.ts) |

Run `bun docs/scripts/prepare.ts --coverage` to refresh these counts for a new revision.

## Original audit

Snapshot of [the audited revision](https://github.com/851-labs/foreign-views/tree/ebc8bea). These are inventory counts. Several public imports can lead to a single page.

| Surface | What the audit found | Consequence |
| --- | --- | --- |
| [Guides](src/guides.ts) | 18 articles, 107 subsections and 105 code snippets. Nine articles are labeled API reference. | Keep the guides. Give individual members permanent links and examples. |
| [Search](src/search.ts) | 125 indexed sections. `SplitPane`, `ToolbarGroup`, `SidebarSection`, `SidebarItem`, `SidebarFooter` and `FixedRows` are absent by name. | Index names, props, imports and aliases directly. Important material lives only in linked Markdown. |
| [TypeScript](../packages) | Six packages, 26 import paths, 394 named export occurrences plus the Solid client facade. Aliases resolve to 336 symbols, 333 local. Only 47 local symbols have top-level doc comments. | Generate signatures and re-export links. Assign each local entry an owner for behavior and examples. |
| [Component catalog](../packages/core/src/describe.ts) | 28 built-in tags, 40 common style fields and 153 component-specific rows, including 17 handlers. AppKit adds 14 native view descriptors. | Use the existing catalog. Explain defaults, exclusivity, event timing and native behavior once. |
| [Public Swift libraries](../Package.swift) | 26 top-level types and 123 explicitly declared symbols including members and extensions across two products. | Document the surfaces Swift developers import, including implementation requirements for custom controls. |
| [Project tools](../tools/create-app.ts) | A starter has seven scripts. Additional commands run only in the SDK checkout. | Put a working directory, prerequisites, window behavior and expected result on every command example. |

The TypeScript count follows the export maps in each package manifest. Resolve aliases through the TypeScript checker, count each path and spelling once, and report values and type-only exports separately. The Swift count uses public symbol graphs from both products, including extension files, with a source location and without synthesized members. Record the SDK revision, compiler versions and extraction rules alongside future coverage reports.

## Organize the site around reader intent

| Section | Reader’s question | First destinations |
| --- | --- | --- |
| **Start** | How do I get a window running? | Try an app, start a project, or embed a panel in a Swift app. Each path ends with one edit, one test and a build. |
| **Guides** | How do I build this feature? | Windows and navigation, state and events, lists and data, native modules, hybrid views, testing, debugging, distribution. |
| **API reference** | What can I pass here and what happens next? | Components, package exports, Swift products, CLI commands and configuration. Browse by purpose or by package. |
| **Examples** | Where is this used in a working app? | Search by capability, renderer, runtime and host. Link a relevant file, a test, a command and one interaction to try. |
| **Internals** | How does it work and what does it cost? | Event flow, threading, packet format, lifecycle, release selection, benchmarks and measurement limits. |

Keep a short, ordered sidebar for tutorials. Give the reference its own index, package switcher and member list. Move Inspector into the debugging journey. Keep one canonical explanation of a shared concept. A guide should link to the relevant member at the line where the reader needs it.

## Verify a complete lookup

A developer wants folders to stay expanded after search. The guide starts with the [Library window](navigation.md), adds a nested item and an expansion state keyed by the folder ID, then exercises filtering. The reference answers four questions on the same page.

| Question | What to check on the [SidebarItem page](https://foreign-views-docs.851.workers.dev/api/components/sidebar-item) |
| --- | --- |
| Where does it belong? | `SplitView → Sidebar → SidebarSection → SidebarItem`. Show nesting, the optional context menu and native outline behavior. Link the toolbar and split pane siblings. |
| How do I use it? | A switch between React, Solid and plain TypeScript changes both the import and the complete code. Explain the child-array constructor in AppKit. Show one offscreen screenshot of the working result and include a text description. |
| Who owns expansion? | `defaultExpanded` seeds the initial state. For app-owned state, pair `expanded` with `onExpandedChange?: (expanded: boolean) => void`. Explain the different initial behavior of a section and a nested row. Distinguish selection, expansion and sidebar collapse. |
| How do I verify it? | Expand a folder, filter and restore it, then open a menu on a different row. Show the affected ID, keyboard path and expected state. Link [Mail](../apps/mail/Mailboxes.tsx), the [three-renderer test](../packages/core/tests/navigation.test.tsx) and [native tests](../packages/native/Tests/ForeignViewsNativeTests/WindowNavigationTests.swift). |

Try `SidebarItem.onExpandedChange`, `@foreign-views/appkit`, `outline view` and `keep folders open` in search. The exact member should rank first for the first query and land on the signature. The conceptual query should lead to the guide. Check keyboard selection, Back, refresh, copy link, narrow screens and the offline reader.

## Generate facts and write behavior

Build a small manifest shared by the website, search, offline HTML and coverage reports. Each record needs a stable ID, route, kind, source, import paths, aliases, supported contexts, member IDs, associated examples and related pages. Give identical re-exports one canonical definition. Keep distinct APIs with the same name separate. For example, `List` and `FixedRows` have different jobs, and the React and Solid forms of `runApp` take different inputs.

| Source | How to extract it | What an author adds |
| --- | --- | --- |
| TypeScript packages | Walk `package.json` exports with the repo’s TypeScript compiler and tsconfig. Follow aliases, overloads, unions, generics, inherited members and type-only exports. Handle `export =` for `@foreign-views/solid/client` and the two JSX runtime paths explicitly. | Purpose, working import, behavior, ownership, errors and a minimal example. Link upstream re-exports to their pinned contract. |
| Native UI | Reuse [catalog generation](../tools/catalog.ts), [component definitions](../packages/core/src/components.ts), AppKit descriptors and constructor types. Show applicable shared styles with component overrides. | Valid children, defaults and units, binding conflicts, keyboard and accessibility behavior. Explain constraints such as `Text` children versus `bind`. |
| Swift | On a Mac, extract `ForeignViewsModules` and `ForeignViewsEmbedded` symbol graphs including extension graphs. Deduplicate by identifier, filter synthesized noise and keep declared overloads, protocol defaults and availability. Commit a normalized snapshot with relative sources and a source hash. | A complete conforming type, registration, threading rules, cancellation, teardown and failure cases. Keep discoveries from the user’s installed Apple SDK in the local catalogs. |
| Commands and configuration | Read starter scripts and checkout commands. Test flags against parsers. Check [foreign-views.json](../tools/modules.ts) and [module.json](../packages/core/src/generator.ts) as separate input formats using accepted and rejected fixtures. | Command context, side effects, output path, diagnostic and recovery. Explain generated files separately from handwritten inputs. Avoid invoking arbitrary commands just to get help. |

Each entry needs a short summary and context. A callable or component also needs a runnable example, relevant return or callback semantics, and a link to a working app or test. A type-only entry can link to its consumer. Mark the applicability of Bun, system JavaScriptCore, Swift-owned panels and development mode explicitly. Validate handwritten additions against the manifest so a misspelled member fails the build.

### Coverage that can be checked

1. **Inventory** lists every exported path/name, component, prop, Swift declaration, user-facing command and configuration field. Track aliases, external facades and any deliberately internal exports with a reason. An uncategorized item fails the check.
2. **Reachability** measures canonical entries and members with a working route, anchor and search result. A generated name alone earns no editorial credit.
3. **Usefulness** measures entries with reviewed semantics and a passing example or documented consumer. Show per-package missing IDs. New public surface must meet this bar on introduction. Ratchet existing gaps down by section.
4. **Freshness** checks generation twice for deterministic output. Portable builds verify the Swift source hash. A local macOS check compares regenerated symbol graphs, compiles examples and runs hidden controls. No Mac toolchain is required to build the site.

## Guide coverage

Use these tasks to review guide coverage as the SDK evolves.

1. **First app**. Set up the checkout or a starter, choose React, Solid or plain TypeScript, edit a label, preserve state through refresh, run a headless test and build a signed local app. Give Swift owners a separate Swatchbook path.
2. **Mail**. Build a native toolbar, sidebar and searchable list. Add selection, disclosure, context actions, undo, keyboard navigation and focus. Explain stable identity and when to choose `List`, `FixedRows`, an AppKit table or a paged source.
3. **State and testing**. Use Pulse to compare hooks, signals and direct bindings. Exercise clocks, hot state, stale edits and cancellation. Show the Inspector, headless mounting, native checks, snapshots and common errors.
4. **Extend the SDK**. Start with generated AppKit and SwiftUI declarations. Build a custom view, then a two-way binding, then a service. Show module configuration, capability mismatch, registration, linked products and embedding.
5. **Hybrid content and shipping**. Use Lumen, Scope and Folio for Metal, local WebKit and document controllers. Explain data boundaries, accessibility, cleanup, Bun versus JavaScriptCore, release selection, signing scope and size checks.
6. **Operate and upgrade**. Add a troubleshooting index keyed by actual error messages, migration notes keyed by SDK revision, and a performance guide separating release sizes, launch, input and frame metrics.

## Check the website and offline reader

- The [registry](src/registry.tsx) combines guides and API data. [Navigation](src/navigation.ts) resolves each internal ID into a page and fragment. The offline reader qualifies members with their page IDs to distinguish names shared by multiple pages.
- Check [search](src/search.ts) with a qualified member such as `SidebarItem.onExpandedChange` and a task such as `keep folders open`. Confirm that keyboard navigation reaches the [callback](https://foreign-views-docs.851.workers.dev/api/components/sidebar-item#onExpandedChange) and the [guide](https://foreign-views-docs.851.workers.dev/mail#keep-folders-open) respectively.
- Run the [site checker](scripts/check.ts), [reader walkthrough](tests/Reader.swift) and [Mac verifier](../tools/verify-docs.ts) locally. See the [commands](README.md#verify-the-reader). Keep native checks offscreen.
- Check [Markdown export](tests/markdown.test.ts) across all registered articles. [Code blocks](tests/snippet.test.tsx) must preserve source text, including indentation and JSX markup.

## Delivery order

The [roadmap](../ROADMAP.md#shipped) links each shipped change to its implementation and tests. Use these checks when extending a section.

| Order | Deliverable | Ready when |
| --- | --- | --- |
| FV-77 | Inventory and coverage report | Every current export resolves to one classified record. Adding a temporary export shows the missing ID. A second run is identical. |
| FV-78 | Routes, search and sidebar pilot | The Library → `SidebarItem` → Mail journey works in three renderers, online and offline. |
| FV-79 | Component and package reference | All built-in tags, AppKit descriptors and package entry points have verified member links. Relevant examples compile and the report names any missing prose. |
| FV-80 | Swift, CLI and manifest reference | Both public Swift products regenerate cleanly. Every documented flag and both manifest kinds have fixture checks. |
| FV-81 | Start, guides and sample finder | Each starting path works from a clean project. All 13 demo directories have a discoverable task, source and test. |
| FV-82 | Quality gates and release | All in-scope entries meet the usefulness bar. Build, export, offscreen smoke, accessibility and preview checks pass before promoting the site. |
| FV-83 | Reader layout and Quick start | Run Mail, edit a menu and test the change. Check code copying, Markdown, search, themes, deep links and narrow screens on the website and offline. |
