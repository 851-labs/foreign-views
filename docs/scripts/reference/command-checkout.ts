import { nativeDebug, nativePackage } from "../../../packages/core/src/native-paths";
import { targets, windowTargets } from "../../../tools/cli/targets";
import type { ApiPage } from "../../src/reference/model";
import { command, mac, nativeTools, release, signed } from "./command-entries";

export function checkoutPage(): ApiPage {
  return {
    path: "api/cli/checkout", group: "Commands", title: "In the SDK checkout",
    terms: ["SDK checkout commands", "repository scripts", "repository root"], source: "package.json",
    summary: "Create a project, develop a window or package a demo from the Foreign Views repository root.",
    context: ["SDK checkout", "Bun", "JavaScriptCore", "Swift panels"],
    details: [
      mac + " Install workspace dependencies once with `bun install --frozen-lockfile --ignore-scripts`. Run these commands beside the repository’s `package.json`.",
      "Here `bun run dev` takes a demo name or entry file, and `bun run build` can package several apps. In a generated project both commands use its own entry.",
      "On a shared Mac, use the build, snapshot or verification commands. The development watcher and demo launcher normally bring windows to the front. Set `FOREIGN_VIEWS_OFFSCREEN=1` to keep tests hidden and reject launches through `--open`.",
    ],
    links: [
      { title: "Set up the SDK", id: "setup" }, { title: "Mail", id: "mail" },
      { title: "In your project", id: "api-cli-project" },
      { title: "Local checks", id: "api-cli-checks" }, { title: "Benchmarks", id: "api-cli-benchmarks" },
      { title: "Documentation scripts", id: "api-cli-docs" },
    ],
    sections: [
      { key: "develop", title: "Start and inspect a window", entries: [
        command({
          script: "start", source: "tools/cli/build.ts", effect: "Opens a window",
          summary: "Build and open a signed demo. Omit the name to launch Pulse React.",
          usage: "[demo] [--list | --help]", args: "logbook",
          note: "Logbook opens with 100,000 sample rows. Search for thumbnail and choose Errors to inspect matching records.",
          details: [
            "Run `bun run start --list` to see the targets without launching a window. The available names are " +
              Object.keys(targets).map(id => "`" + id + "`").join(", ") + ".",
            "This command passes `--open` to the builder. For a build without a launch, run `bun run build logbook`.",
          ],
          terms: Object.values(targets),
          links: [{ title: "Demo walkthroughs", id: "apps" }, { title: "Build targets", source: "tools/cli/targets.ts" }],
        }),
        command({
          script: "create-app", source: "tools/create-app.ts", summary: "Create a movable macOS project with one renderer, a test and a vendored SDK.",
          usage: "<new-directory> [--appkit | --react | --solid] [--swiftui]  |  --help",
          args: "../Reading --react --swiftui",
          note: "Creates ../Reading and prints setup commands. Change into that directory and install dependencies before using the project scripts. Nothing launches automatically.",
          details: [
            "The plain TypeScript counter uses AppKit by default. Choose one adapter. Add `--swiftui` to any adapter for a reading tracker with generated Stepper, Gauge and Toggle bindings.",
            "Use a new directory with 1–80 ASCII letters, digits or hyphens, starting with a letter. If the destination already exists, choose another path. Existing directories and symlinks are never replaced.",
          ],
          links: [{ title: "Create a project", id: "new-project" }, { title: "Use the seven project scripts", id: "api-cli-project" }, { title: "Creation tests", source: "tools/tests/create-app.test.ts" }],
        }),
        command({
          script: "--cwd " + nativePackage + " build", key: "build-native", source: nativePackage + "/package.json", summary: "Compile the debug Swift host used by Bun without opening an app.",
          note: "Look for `libForeignViewsNative.dylib` in `" + nativeDebug + "`. If compilation fails, fix the first Swift diagnostic and repeat the command before starting the watcher.",
          details: [
            "The checkout runs SwiftPM inside `" + nativePackage + "`. Development and snapshot commands already build this host. Use this command to check a Swift change on its own.",
          ],
          links: [{ title: "Swift workspace", source: nativePackage + "/Package.swift" },
            { title: "Run native tests", id: "api-cli-checks--test-native" }],
        }),
        command({
          script: "dev", source: "tools/cli/dev.ts", effect: "Opens a window", summary: "Build the debug host, open one Bun window and watch its imported files.",
          usage: "[demo | App.ts | App.tsx] [--solid] [--inspect | --inspect-sources] [--list | --help]", args: "mail --inspect",
          note: "Interactive only. Edit apps/mail/src/App.tsx and save. Keep this terminal open for diagnostics. Close the window or press Control-C to stop.",
          details: [
            "The default is Pulse React. Use `--solid` for Pulse Solid or to select the Solid compiler for a JSX entry. TypeScript entries ending in .ts use AppKit. A custom entry exports `windowOptions` and a default component or factory.",
            "Enable the local inspector with `--inspect`. Choose `--inspect-sources` to include available TSX source locations. For a missing entry, check the filename or point directly at it. Use `bun run start swatchbook` for the Swift-hosted demo.",
          ],
          links: [{ title: "Run your project", id: "api-cli-project--dev" }, { title: "Fast Refresh", id: "refresh" }, { title: "Mail sidebar", source: "apps/mail/src/Mailboxes.tsx" }],
        }),
        command({
          script: "inspect", source: "tools/inspect.ts", summary: "Query a running development window from a second terminal. The client opens no window.",
          usage: "<command> [--pid PID] [--json] [--limit N] [--kind K] [--search S] [--offset N] [--help]",
          args: "list --json", note: "Lists development processes as JSON. If the array is empty, run a demo with inspection enabled. If several are open, supply the PID of the intended one.",
          terms: ["list", "watch", "tree", "node", "hit", "bridge", "events", "explain", "frames", "press", "submit", "text", "toggle", "slider"],
          details: [
            "Use `tree` to find element IDs. Only this command accepts `--kind`, `--search` and `--offset`. Read a page or history of 1–250 rows with `--limit`. Use `node ID` for details or `hit X Y` for a point measured from the top left.",
            "Use `bridge`, `events` or `frames` to separate commit, input and event-pump timings. `explain [BATCH]` connects an input to its commits. In a terminal, Space pauses `watch` and Q exits. Pipes and JSON get a single sample.",
            "For test data only, set `FOREIGN_VIEWS_INSPECT_ACTIONS=1` on the target app before launch to allow `press ID`, `submit ID`, `text ID VALUE`, `toggle ID on|off` or `slider ID NUMBER`. Use `FOREIGN_VIEWS_INSPECT_LABELS=1` on the target to expose labels. Both options are off by default.",
          ],
          links: [{ title: "Inspector workflow", id: "inspector" }, { title: "Exercise both renderers", id: "api-cli-checks--check-inspector" }],
        }),
        command({
          script: "snapshot", source: "tools/snapshot.ts", effect: "Offscreen", summary: "Run a temporary debug host and save a layout preview after the first successful native commit.",
          usage: "[demo | entry.ts[x]] [file.png] [--help]", args: "mail .build/snapshots/mail.png",
          note: "Writes .build/snapshots/mail.png, then stops the process. With no arguments it captures Pulse to .build/snapshots/pulse.png.",
          details: [
            "Choose a .png path. If you see “No snapshot”, check the entry and graphics session. For late content set `FOREIGN_VIEWS_SNAPSHOT_DELAY` in seconds, up to 60. Swatchbook uses its own Swift preview build.",
            "Offscreen previews exclude title bars and shadows. Only on a dedicated display, replace the offscreen setting with `FOREIGN_VIEWS_VISIBLE_TESTS=1` to activate the window and request a composited capture.",
          ], links: [{ title: "Capture a snapshot", id: "snapshots" }, { title: "Snapshot limitations", source: "docs/sdk.md" }],
        }),
      ] },
      { key: "package-windows", title: "Build signed apps", summary: signed, entries: [
        command({
          script: "build", source: "tools/cli/build.ts", summary: "Build one or more named demos, or a project containing src/main.ts. The default demo is Pulse React.",
          usage: "[demo ... | --all | --project directory [--dist] [--solid]] [--jsc] [--all-native] [--open] [--list | --help]",
          args: "mail --jsc", note: "Produces .build/jsc/Mail Demo.app without launching it. Omit the runtime flag to produce Mail Demo.app at the repository root.",
          details: [
            "The default includes Bun, except for Swift-hosted Swatchbook. Use `--jsc` for a system JavaScriptCore window. If a dependency imports Node or Bun APIs, build with Bun or replace the dependency with a Swift service.",
            "For a custom directory use `--project` with its path. The builder checks `src/main.ts` first and accepts `main.ts` for a flat project. Add `--solid` for Solid. Outputs go to `.build/apps` or `.build/jsc`. Add `--dist` only with a project to write to its own `dist` or `dist/jsc`.",
            "Use `--all-native` to retain controls referenced only by dynamic names. Add `--open` only if you intend to launch every selected app. The internal `swatchbook --preview` pair is reserved for the snapshot helper.",
            "Run `bun run build --all` for all " + Object.keys(targets).length + " demos. Add `--jsc` for the " + windowTargets.length +
              " portable windows in `.build/jsc`. Logbook and Inspector use Node APIs, Relay uses Bun and Swatchbook hosts Swift panels.",
          ], links: [{ title: "Build inside your project", id: "api-cli-project--build" }, ...release, { title: "Verify portable windows", id: "api-cli-checks--check-jsc" }],
        }),
      ] },
      { key: "catalogs", title: "Look up controls and generate bindings", entries: [
        command({
          script: "describe", source: "tools/describe.ts", summary: "Read the generated component catalog without invoking Swift or opening an app.",
          usage: "[Component | --all] [--json] [--help]", args: "SidebarItem --json",
          note: "The `toolkit` field identifies the package that owns the component. For `SidebarItem`, it is `appkit`.",
          details: [
            "Omit `--json` to see the TypeScript, React and Solid import paths alongside the props, handlers and shared styles.",
            "Names are case-insensitive. Omit the name to list all supported names. JSON output is a single object for one component and an array for the whole catalog with `--all`.",
          ],
          links: [{ title: "SidebarItem", id: "api-components-sidebar-item" },
            { title: "Look up a toolkit in TypeScript", id: "api-packages-core-describe--toolkitFor" }],
        }),
        command({
          script: "catalog", source: "tools/catalog.ts", summary: "Derive the checked-in component descriptions from TypeScript component and style declarations.",
          usage: "[--check] [--help]", args: "--check",
          note: "Compares packages/core/src/component-data.generated.ts with the current source. For stale descriptions, rerun without the check flag and review the generated file.",
          links: [{ title: "Component declarations", source: "packages/core/src/components.ts" }],
        }),
        ...nativeTools(false),
      ] },
    ],
  };
}
