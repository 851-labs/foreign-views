import { nativeDebug, nativePackage } from "../../../packages/core/src/native-paths";
import { targets, windowTargets } from "../../../tools/targets";
import type { ApiEntry, ApiPage } from "../../src/reference/model";
import { command, mac, nativeTools, release, signed } from "./command-entries";

const tryDemo: Record<keyof typeof targets, string> = {
  logbook: "Search for queue in 100,000 sample rows, then select Errors to narrow the result.",
  scope: "On a Metal-capable Mac, pause the knot with Space, then change the ribbon width.",
  tidepool: "Move through the simulated tide with the arrow keys. Each step advances 15 minutes.",
  folio: "Press Command-F and search the included PDF for current. Return steps through three hits.",
  swatchbook: "Move a color slider, then switch adapters. Swift keeps the edited colors across both panels.",
  pulse: "Turn off the first Coral pad in React. The active count drops from 24 to 23.",
  "pulse-solid": "Press Shift to rotate the Solid grid, then Reset to restore its 24 active pads.",
  lumen: "On a Metal-capable Mac, pause with Space and move a point in the WebKit curve editor.",
  relay: "On a Metal-capable Mac, choose 10K and search the local satellite catalog for Orion-1250.",
  waveform: "Toggle Harmonics to change the path drawn in the local WebKit view.",
  inspector: "Start a second demo with inspection enabled to see its tree. Packaged apps do not advertise inspectors.",
  mail: "Select a sidebar folder, search with Command-F, then switch list implementations with Use AppKit List.",
  siri: "Create a conversation with Command-N and try a directions request. The replies use local samples.",
};

function demos(scripts: Record<string, string>): ApiEntry[] {
  const list: ApiEntry[] = [];
  for (const [script, body] of Object.entries(scripts)) {
    const match = /^bun run tools\/build\.ts ([\w-]+) --open$/.exec(body);
    if (!match) continue;
    const id = match[1] as keyof typeof targets;
    if (!targets[id] || !tryDemo[id]) throw Error("Missing demo command notes for " + script);
    const name = targets[id];
    const source = id === "swatchbook" ? "apps/swatchbook/src/Swatchbook.swift" : "apps/" + id + "/src/main.ts";
    list.push(command({
      script, source: "tools/build.ts", effect: "Opens a window", terms: [name],
      summary: (script === "start" ? "Shortcut for Pulse React. " : "") + "Build and open `" + name + ".app` in the checkout root.",
      note: tryDemo[id],
      details: ["For a build without a launch, use `bun run build " + id + "`. The shortcut passes `--open` and stops if offscreen mode is enforced."],
      links: [{ title: name + " entry", source }, { title: "Demo walkthroughs", id: id === "inspector" ? "inspector" : "apps" }],
    }));
  }
  return list;
}

export function checkoutPage(scripts: Record<string, string>): ApiPage {
  return {
    path: "api/cli/checkout", group: "Commands", title: "SDK checkout commands", source: "package.json",
    summary: "Create a project, develop a window or package a demo from the Foreign Views repository root.",
    context: ["SDK checkout", "Bun", "JavaScriptCore", "Swift panels"],
    details: [
      mac + " Install the locked workspace dependencies once using the quickstart. Run these commands beside the repository’s package.json.",
      "On a shared Mac, use the build, snapshot or verification commands. The development watcher and demo shortcuts normally bring windows to the front. Set `FOREIGN_VIEWS_OFFSCREEN=1` to keep tests hidden and reject launches through `--open`.",
    ],
    links: [
      { title: "Setup", id: "quickstart" }, { title: "Inside a new project", id: "api-cli-project" },
      { title: "Local checks", id: "api-cli-checks" }, { title: "Benchmarks", id: "api-cli-benchmarks" },
      { title: "Documentation scripts", id: "api-cli-docs" },
    ],
    sections: [
      { key: "develop", title: "Start and inspect a window", entries: [
        command({
          script: "create-app", source: "tools/create-app.ts", summary: "Create a movable macOS project with one renderer, a test and a vendored SDK.",
          usage: "<new-directory> [--appkit | --react | --solid] [--swiftui]  |  --help",
          args: "../Reading --react --swiftui",
          note: "Creates ../Reading and prints setup commands. Change into that directory and install dependencies before using the project scripts. Nothing launches automatically.",
          details: [
            "The plain TypeScript counter uses AppKit by default. Choose one adapter. Add `--swiftui` to any adapter for a reading tracker with generated Stepper, Gauge and Toggle bindings.",
            "Use a new directory with 1–80 ASCII letters, digits or hyphens, starting with a letter. If the destination already exists, choose another path. Existing directories and symlinks are never replaced.",
          ],
          links: [{ title: "Use the seven project scripts", id: "api-cli-project" }, { title: "Creation tests", source: "tools/tests/create-app.test.ts" }],
        }),
        command({
          script: "build:native", source: "package.json", summary: "Compile the debug Swift host used by Bun without opening an app.",
          note: "Look for `libForeignViewsNative.dylib` in `" + nativeDebug + "`. If compilation fails, fix the first Swift diagnostic and repeat the command before starting the watcher.",
          details: [
            "The checkout runs SwiftPM inside `" + nativePackage + "`. Development and snapshot commands already build this host. Use this command to check a Swift change on its own.",
          ],
          links: [{ title: "Swift workspace", source: nativePackage + "/Package.swift" },
            { title: "Run native tests", id: "api-cli-checks--test-native" }],
        }),
        command({
          script: "dev", source: "tools/dev.ts", effect: "Opens a window", summary: "Build the debug host, open one Bun window and watch its imported files.",
          usage: "[demo | App.ts | App.tsx] [--solid] [--inspect | --inspect-sources]", args: "mail --inspect",
          note: "Interactive only. Edit apps/mail/src/App.tsx and save. Keep this terminal open for diagnostics. Close the window or press Control-C to stop.",
          details: [
            "The default is Pulse React. Use `--solid` for Pulse Solid or to select the Solid compiler for a JSX entry. TypeScript entries ending in .ts use AppKit. A custom entry exports `windowOptions` and a default component or factory.",
            "Enable the local inspector with `--inspect`. Choose `--inspect-sources` to include available TSX source locations. For a missing entry, check the filename or point directly at it. Swatchbook has a Swift entry and uses the separate build command.",
          ],
          links: [{ title: "Fast Refresh", id: "refresh" }, { title: "Mail sidebar", source: "apps/mail/src/Mailboxes.tsx" }],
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
          usage: "[demo | entry.ts[x]] [file.png]", args: "mail .build/snapshots/mail.png",
          note: "Writes .build/snapshots/mail.png, then stops the process. With no arguments it captures Pulse to .build/snapshots/pulse.png.",
          details: [
            "Choose a .png path. If you see “No snapshot”, check the entry and graphics session. For late content set `FOREIGN_VIEWS_SNAPSHOT_DELAY` in seconds, up to 60. Swatchbook uses its own Swift preview build.",
            "Offscreen previews exclude title bars and shadows. Only on a dedicated display, replace the offscreen setting with `FOREIGN_VIEWS_VISIBLE_TESTS=1` to activate the window and request a composited capture.",
          ], links: [{ title: "Snapshot limitations", source: "docs/sdk.md" }],
        }),
      ] },
      { key: "package-windows", title: "Build signed apps", summary: signed, entries: [
        command({
          script: "build", source: "tools/build.ts", summary: "Build one or more named demos, or a project containing src/main.ts. The default demo is Pulse React.",
          usage: "[demo ... | --all | --project directory [--dist] [--solid]] [--jsc] [--all-native] [--open]",
          args: "mail --jsc", note: "Produces .build/jsc/Mail Demo.app without launching it. Omit the runtime flag to produce Mail Demo.app at the repository root.",
          details: [
            "The default includes Bun, except for Swift-hosted Swatchbook. Use `--jsc` for a system JavaScriptCore window. If a dependency imports Node or Bun APIs, build with Bun or replace the dependency with a Swift service.",
            "For a custom directory use `--project` with its path. The builder checks `src/main.ts` first and accepts `main.ts` for a flat project. Add `--solid` for Solid. Outputs go to `.build/apps` or `.build/jsc`. Add `--dist` only with a project to write to its own `dist` or `dist/jsc`.",
            "Use `--all-native` to retain controls referenced only by dynamic names. Add `--open` only if you intend to launch every selected app. The internal `swatchbook --preview` pair is reserved for the snapshot helper.",
          ], links: release, terms: ["--preview"],
        }),
        command({
          script: "build:all", source: "tools/build.ts", summary: "Build every default demo using the checkout’s target list. This shortcut supplies the all-targets flag.",
          usage: "[--jsc] [--all-native] [--open]", args: "--jsc",
          note: "Writes " + windowTargets.length + " standalone windows under .build/jsc. The default build produces " + Object.keys(targets).length + " signed apps at the checkout root.",
          details: [
            "The portable list is " + windowTargets.map(id => "`" + id + "`").join(", ") + ". Logbook and Inspector use Node APIs, Relay needs Bun and Swatchbook already hosts panels in Swift.",
            "Avoid `--open` here unless you intend to launch the whole set. To investigate a failure, rebuild the named demo alone.",
          ], links: [{ title: "Build targets", source: "tools/targets.ts" }, { title: "Verify portable windows", id: "api-cli-checks--check-jsc" }],
        }),
        command({
          script: "build:tiny", source: "package.json", summary: "Build the same one-label React fixture for both release runtimes.",
          note: "Writes TinyWindow.app to .build/apps and .build/jsc. If one build fails, reproduce it with the checkout build command and the linked project directory.",
          links: [{ title: "Label entry", source: "benchmarks/bundle-size/TinyWindow/main.ts" }, { title: "Compare label sizes", id: "api-cli-checks--check-size" }],
        }),
      ] },
      { key: "catalogs", title: "Look up controls and generate bindings", entries: [
        command({
          script: "describe", source: "tools/describe.ts", summary: "Read the generated component catalog without invoking Swift or opening an app.",
          usage: "[Component | --all] [--json] [--help]", args: "SidebarItem --json",
          note: "Prints the SidebarItem contract with props, handlers and shared styles. If a lookup fails, omit the name to list all supported names.",
          details: ["Names are case-insensitive. Choose one component or `--all` for the whole catalog. JSON output is a single object for one component and an array for a list."],
          links: [{ title: "SidebarItem", id: "api-components-sidebar-item" }],
        }),
        command({
          script: "catalog", source: "tools/catalog.ts", summary: "Derive the checked-in component descriptions from TypeScript component and style declarations.",
          usage: "[--check]", args: "--check",
          note: "Compares packages/core/src/component-data.generated.ts with the current source. For stale descriptions, rerun without the check flag and review the generated file.",
          links: [{ title: "Component declarations", source: "packages/core/src/components.ts" }],
        }),
        ...nativeTools(false),
      ] },
      { key: "launch", title: "Open a demo", summary: "These shortcuts launch a signed app. For a shared desktop use the build command instead.", entries: demos(scripts) },
    ],
  };
}
