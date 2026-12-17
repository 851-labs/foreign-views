import type { ApiEntry, Link } from "../../src/reference/model";

export type Command = {
  script: string;
  key?: string;
  source: string;
  summary: string;
  note: string;
  usage?: string;
  args?: string;
  details?: string[];
  terms?: string[];
  links?: Link[];
  effect?: "Offscreen" | "Opens a window" | "Dedicated display" | "Local server" | "Publishes" | "Terminal";
};

type Directory = "SDK checkout" | "Generated project";

export function command({ script, key, source, summary, note, usage, args, details, terms, links, effect = "Terminal" }: Command,
  directory: Directory = "SDK checkout"): ApiEntry {
  const name = "bun run " + script;
  const signature = usage ? name + " " + usage : name;
  const prefix = effect === "Dedicated display" ? "FOREIGN_VIEWS_VISIBLE_TESTS=1 " :
    effect === "Offscreen" ? "FOREIGN_VIEWS_OFFSCREEN=1 " : "";
  const code = prefix + name + (args ? " " + args : "");
  return {
    key: key ?? script.replaceAll(" ", "-"), name, signature, source, summary, role: effect,
    terms: [script, ...new Set(signature.match(/--[a-z-]+/g)), ...(terms ?? [])],
    details, links,
    examples: [{ title: directory + " · " + effect, language: "sh", code, note }],
  };
}

export const configuration: Link[] = [
  { id: "api-config-foreign-views", title: "foreign-views.json" },
  { id: "api-config-module", title: "module.json" },
];

export const mac = "Use macOS 26 or later, Bun, Swift 6.2 or newer and the macOS 26 SDK or newer. Native window tests need a logged-in graphics session.";
export const signed = "The builder stages and verifies an ad hoc signature before replacing a matching app. A failed build leaves the previous bundle intact. Distribution needs separate signing and notarization.";
export const release: Link[] = [
  { title: "Build and verify the bundle", id: "shipping-build" },
  { title: "Choose Bun or JavaScriptCore", id: "shipping-runtime" },
  { title: "Release builder", source: "tools/cli/release/release.ts" },
  { title: "Compare runtimes", source: "docs/standalone.md" },
  { title: "Bundle checks", id: "api-cli-checks--check-bundles" },
];

export function nativeTools(project: boolean): ApiEntry[] {
  const cwd = project ? "Generated project" : "SDK checkout";
  return [
    command({
      script: "appkit", source: "tools/cli/appkit.ts", summary: "Ask the installed SDK which NSControl subclasses and setters the Swift compiler can use.",
      usage: "[Class] [--json | --html | --emit [--props a,b] [--bind key | --press]] [--help]",
      args: "NSSlider --props minValue,maxValue,isContinuous --bind doubleValue --emit",
      note: "Prints a module declaration to stdout. Review the selected setters and binding before adding them to a handwritten manifest.",
      details: [
        "Omit the class to list controls. Pass one name to see checked properties and their declaring types. Use `--json` for rejected fields or redirect `--html` to `AppKit.html` for an offline browser.",
        "With `--emit`, choose comma-separated properties without spaces. Pick a two-way `--bind` property or a `--press` action. If a setter is unavailable on this SDK, remove it or use a Swift adapter.",
      ],
      links: [...configuration, { title: "Checked slider example", source: "tools/check/native/appkit.ts" }],
    }, cwd),
    command({
      script: "swiftui", source: "tools/cli/swiftui.ts", summary: "Discover SwiftUI initializers and compile candidate calls for the macOS 26 deployment target.",
      usage: "[View ...] [--json | --html | --emit] [--form id] [--help]",
      args: "Stepper Gauge Toggle --emit",
      note: "Prints one combined module on stdout. Review the calls before editing the module declaration. Preserve your modifiers when regenerating.",
      details: [
        "List views with no names. Give a single name to see call IDs and arguments. Use `--form` with the 12 lowercase hexadecimal digits of one listed ID and one view. Otherwise `--emit` takes the first checked form of each named view.",
        "Choose one output mode. Redirect `--html` to `SwiftUI.html` to browse offline. If a control needs a Swift adapter, read the skipped reasons with `--json` and try a supported call or supply a Swift implementation.",
      ],
      links: [...configuration, { title: "Reading tracker inputs", source: "tools/starters/reading-module.json" }],
    }, cwd),
    command({
      script: "modules", source: "tools/cli/modules.ts", summary: "Turn the app’s module list and each module declaration into typed bindings.",
      usage: "[--check] [--swift] [--help]" + (project ? "" : " [demo | directory ...]"),
      args: project ? "--check" : "--check --swift benchmarks/embedded",
      note: project ? "Use the Reading starter or a project with foreign-views.json. A clean check lists the linked modules and leaves the files alone."
        : "Checks the embedded sample’s TypeScript and Swift bindings without rewriting them.",
      details: [
        project ? "The starter passes `./`. If the generator cannot find `foreign-views.json`, put it at the project root and list the trusted module directories, such as `./src/native`. The basic counter has no manifest."
          : "A bare app name means `apps/<name>`. Include a slash for a relative path such as `./BadgeLab`. With no arguments the generator scans demo directories. Supply an explicit directory with `--swift`.",
        "Edit `foreign-views.json` and the listed `module.json` files. For stale bindings, rerun without `--check` to replace `foreign-views.generated.ts` in the source directory. Add `--swift` for a Swift-owned host to generate `ForeignViews.generated.swift` in each module directory. Move any handwritten file that occupies a generated path, then restart development.",
      ],
      links: [...configuration, { title: "Registration and bindings", id: "native-modules" }],
    }, cwd),
    command({
      script: "embed", source: "tools/cli/embed.ts", summary: "Bundle one local panel for JavaScriptCore in a Swift-owned window.",
      usage: "<panel.ts[x]> <output.js> [--solid] [--help]", args: project ? "Panel.ts Resources/Panel.js" : "apps/swatchbook/src/panels/AppKit.ts .build/Panel.js",
      note: project ? "Save the linked Panel.ts example in this project first. The command writes Resources/Panel.js and prints its byte count."
        : "Writes .build/Panel.js and reports the file’s byte count. Swift supplies the editor state when it loads the script.",
      details: [
        "Use an entry that calls `embed` once. Pass `--solid` for Solid JSX without a matching import-source pragma. Add the resulting file to the Swift app’s bundle resources and pass its local URL to the host.",
        "Choose a separate .js file for output. If bundling rejects an import or exceeds 16 MiB, move file and network operations into Swift and remove large assets from the script.",
      ],
      links: [{ title: "Panel.ts and Swift host", id: "embedded" }, { title: "AppKit panel", source: "apps/swatchbook/src/panels/AppKit.ts" }],
    }, cwd),
  ];
}
