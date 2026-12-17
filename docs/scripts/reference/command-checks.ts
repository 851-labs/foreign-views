import { nativePackage } from "../../../packages/core/src/native-paths";
import type { ApiEntry, ApiPage } from "../../src/reference/model";
import { command, mac } from "./command-entries";

function check(name: string, summary: string, note: string, options: { source?: string; usage?: string; args?: string } = {}) {
  return command({
    script: "check:" + name, source: "tools/verify-" + name + ".ts",
    summary, note, effect: "Offscreen", ...options,
  });
}

const existing: ApiEntry = {
  key: "check-size-existing", name: "bun tools/check-size.ts", source: "tools/check-size.ts",
  signature: "bun tools/check-size.ts [--tiny | --update]", role: "Terminal",
  summary: "Compare existing bundles against the checked-in byte counts without compiling or launching anything.",
  terms: ["--tiny", "--update", "baseline.json"],
  details: [
    "With no options all builds must exist. Use `--tiny` to compare only the two label apps. If a file is missing, run the matching build or the full size check first.",
    "Only after reviewing an intentional change, pass `--update` alone to verify every signature and replace `benchmarks/bundle-size/baseline.json`. It cannot update a subset. Review the toolchain and byte differences together.",
  ],
  examples: [{ title: "SDK checkout · Terminal", code: "bun tools/check-size.ts --tiny", language: "sh",
    note: "After build:tiny this prints two rows. The baseline stays unchanged on success or failure." }],
  links: [{ title: "Current baseline", source: "benchmarks/bundle-size/baseline.json" },
    { title: "Threshold tests", source: "tools/tests/bundle-size.test.ts" }],
};

export function checksPage(): ApiPage {
  return {
    path: "api/cli/checks", group: "Commands", title: "Local verification commands", source: "package.json",
    context: ["SDK checkout", "Offscreen by default"],
    summary: "Start with the checkout tests, then choose a focused native, packaging or project check. A failed assertion or build returns a nonzero exit code.",
    details: [
      mac + " Start at the repository root after installing the locked workspace dependencies. Some checks create independent projects using Bun’s offline cache.",
      "Verification runs offscreen by default. The examples keep native windows hidden. Only in a dedicated display session, remove the offscreen override and set `FOREIGN_VIEWS_VISIBLE_TESTS=1` for checks that support activation. Offscreen mode takes precedence.",
      "Read the first failing diagnostic in the terminal. Fix the named input or rebuild its generator, then rerun the focused command before repeating a longer suite.",
    ],
    links: [
      { title: "Project-local check", id: "api-cli-project--check" }, { title: "Window settings", source: "tools/verification.ts" },
      { title: "Performance measurements", id: "api-cli-benchmarks" },
    ],
    sections: [
      { key: "suite", title: "Check the workspace", entries: [
        command({
          script: "test", source: "package.json", summary: "Run the Bun tests under packages, apps and tools/tests.",
          note: "The terminal lists failed assertions by file. Isolate a failure with Bun’s test runner on the named file before repeating the complete suite.",
        }),
        command({
          script: "test:native", source: "package.json", effect: "Offscreen",
          summary: "Run the Swift tests for the native host and embedded panels in the private Swift workspace.",
          note: "Run `bun tools/scenes.ts` at the checkout root to prepare the demo scenes first. SwiftPM lists the test count and any failed assertions.",
          details: [
            "This runs `swift test` serially in `" + nativePackage + "`. The panel tests use Bun to bundle local fixtures. Install the checkout dependencies first and use a Metal-capable Mac.",
          ],
          links: [{ title: "Swift workspace scripts", source: nativePackage + "/package.json" },
            { title: "Build the debug host", id: "api-cli-checkout--build-native" }],
        }),
        command({
          script: "check", source: "package.json", effect: "Offscreen",
          summary: "Check generated schema, component metadata and bindings, then verify TypeScript, package line coverage, native scenes and TinyWindow sizes.",
          note: "Requires a Metal-capable Mac. The first failure stops the chain. Regenerate stale declarations from their inputs, then rerun to check both signed label apps.",
          links: [{ title: "Regenerate bindings", id: "api-cli-checkout--modules" }, { title: "Component catalog", id: "api-cli-checkout--catalog" },
            { title: "Coverage report", id: "api-cli-checks--check-coverage" }],
        }),
        command({
          script: "check:coverage", source: "tools/coverage.ts", effect: "Offscreen", usage: "[--ts]",
          summary: "Run the Bun and Swift tests and require every measured package source line to execute.",
          note: "Read covered and total lines for each package. Any missed lines, incomplete reports or failing tests cause a nonzero exit.",
          details: [
            "Use `bun run check:coverage --ts` to run only the Bun suites. The full command prepares its own temporary scenes and measures executable lines in TypeScript and Swift under `packages/*/src`.",
            "Follow each reported file and line range. Add a test that exercises the missing behavior. If a runtime module has no line map, check that a test loads and uses it. Rerun the full command to confirm zero misses.",
          ],
          links: [{ title: "State and testing", id: "testing" }, { title: "Bun tests", id: "api-cli-checks--test" },
            { title: "Swift tests", id: "api-cli-checks--test-native" }],
        }),
        check("docs", "Validate documentation links, type-check guide snippets and exercise native examples in temporary projects.",
          "Look for the failing filename or link in the terminal. Correct the guide’s source snippet, then repeat this check and the portable site build."),
      ] },
      { key: "releases", title: "Verify packaging and size", entries: [
        check("bundles", "Rebuild the default demos, stage clean copies, check signatures, licenses, native dependencies and sizes, then exercise each app.",
          "The report names each verified app. If one fails, rebuild that target alone and check the first diagnostic. The signed originals stay in the checkout."),
        check("jsc", "Build and verify the portable demos with the system JavaScriptCore framework.",
          "The verifier checks Main.js and the linked host under .build/jsc. For a rejected built-in import, move that operation into Swift or keep the Bun release.",
          { source: "tools/verify-bundles.ts" }),
        check("embedded", "Rebuild Swatchbook and verify two Swift-hosted editors in each of the three renderers.",
          "The check prints the result of nine actions and type-checks the exported SwiftUI gradient. Rebuild the panel scripts after changing their inputs."),
        check("size", "Build both signed TinyWindow apps and compare their byte counts with the label baselines.",
          "Read the total, native and program columns separately. If one exceeds its allowance, inspect the corresponding host, executable or script.",
          { source: "package.json" }),
        check("size:all", "Run release-selection tests and rebuild all 24 signed cases, including both labels and the Swift panel host.",
          "The terminal shows exact bytes. Growth beyond 96 KiB total, 64 KiB native, 96 KiB Bun executable or 16 KiB JavaScript fails independently. Compare toolchain versions before changing a baseline.",
          { source: "package.json" }),
        existing,
      ] },
      { key: "projects", title: "Move projects and dependencies", entries: [
        check("projects", "Create and relocate each renderer’s counter starter, then verify its edit cycle and signed Bun and JavaScriptCore releases.",
          "Each adapter prints a result after launch without its source. For offline dependency failures, populate the checkout’s Bun cache first.", { usage: "[--swiftui]" }),
        check("swiftui-projects", "Repeat project relocation with Reading, including SwiftUI discovery and binding regeneration.",
          "The runner checks the page count after a live edit. If a discovered call changes, inspect the local SDK’s initializer list.",
          { source: "tools/verify-projects.ts" }),
        check("swiftpm", "Link a local Swift package with two library products and a resource into a disposable project.",
          "The final checks launch moved apps after removing the sample sources. If a resource is missing, inspect the product manifest and the app’s Resources directory."),
        check("swift-consumer", "Generate both binding languages and move an independent Swift host with an embedded TypeScript counter.",
          "The local check reports actions and bytes. The optional network check requires a Git checkout whose exact HEAD is available in the public repository. Omit that option for an archive.",
          { usage: "[--github]" }),
      ] },
      { key: "bindings", title: "Discover and link native controls", entries: [
        check("appkit", "Scan AppKit, exercise generated declarations and verify the exported controls in a relocated binary.",
          "The report counts verified setters. For missing properties, inspect the class with the AppKit discovery command on this Mac."),
        check("swiftui", "Compile candidate calls against the local SDK and check the generated examples across all three adapters.",
          "Read the call counts for this SDK version. If a signature changed, inspect that view with the SwiftUI discovery command."),
        check("initializers", "Verify typed SwiftUI calls, ordered modifiers and the live Reading controls.",
          "The runner names each entry it exercises. Compare a failed form with the local compiler diagnostic and regenerate its bindings."),
        check("modules", "Verify linked views, controllers, services, binding corrections and rejection by an incompatible host.",
          "The example repeats the binding test twice. Supply a positive integer for the round count. The default is one.", { usage: "[--binding-rounds N]", args: "--binding-rounds 2" }),
        check("controls", "Drive a native slider, switch and reset across adapters and test a JavaScriptCore window.",
          "The report includes target actions and a requested close. For stale values, inspect the event handler and the corrected binding value."),
        check("pickers", "Verify AppKit and SwiftUI date and color controls across the sample renderers.",
          "The terminal identifies each renderer. Compare the failing fixture’s projected value with its native change callback."),
      ] },
      { key: "sessions", title: "Exercise live windows", entries: [
        check("refresh", "Edit a React counter and hybrid view, including recovery from invalid code and a broken shader.",
          "Expect the same process after recovery. If state resets, check component identity and keyed state versions."),
        check("solid-refresh", "Edit Solid components and verify retained signals, keyed state and error recovery.",
          "The log includes the process ID. Check the hot-state key and version if a value resets unexpectedly."),
        check("appkit-refresh", "Verify AppKit edits, asset reload, disposal and the Scope shader update.",
          "A rejected edit must leave the last good controls usable. Check teardown and retained state if the process or selection changes."),
        check("static", "Run the experimental static-template refresh comparison on Pulse.",
          "Check the failing adapter and edit in the terminal. Use the separate static benchmark for timing results.", { source: "benchmarks/static/refresh.ts" }),
        check("native", "Combine AppKit, SwiftUI and Metal, then exercise large Logbook tables and paged navigation.",
          "Use a Metal-capable Mac. The log separates drawing failures from the 100,000-row and million-row checks."),
        check("loop", "Exercise main-loop ownership, worker exit, signal handling and bounded shutdown.",
          "The runner checks for unintended activation in offscreen mode. A failed variant identifies the host and exit path to inspect."),
        check("inspector", "Exercise inspector discovery, node details, actions and timing against real development windows.",
          "The runner reports process and commit data. If discovery fails, check the development build and the target’s inspector setting."),
        check("mail", "Exercise Mail selection, search, menu commands and transitions between SwiftUI and the AppKit list.",
          "Look for the failing list and selection step. Check that an item’s stable ID survives the filtered result."),
        check("folio", "Exercise PDF previews, bookmarks, zoom, focus and search in the linked Folio sample.",
          "The report confirms six thumbnails and three search hits. If the bindings are stale, regenerate Folio’s module before retrying."),
      ] },
    ],
  };
}
