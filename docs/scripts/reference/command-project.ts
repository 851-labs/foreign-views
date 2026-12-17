import type { ApiPage } from "../../src/reference/model";
import { command, mac, nativeTools, release, signed } from "./command-entries";

export function projectPage(): ApiPage {
  return {
    path: "api/cli/project", group: "Commands", title: "In your project",
    terms: ["Generated project commands", "starter scripts", "project directory"],
    source: "tools/starters/scripts.ts", context: ["Project root", "AppKit", "React", "Solid"],
    summary: "Run these seven scripts inside the project created by `bun run create-app`. Its `dev` and `build` scripts already select your app entry.",
    details: [
      mac + " Run `bun install --ignore-scripts` inside the new project once. Keep the lockfile and `vendor/foreign-views` together when moving it.",
      "Edit `src/App.ts` for AppKit or `src/App.tsx` for JSX. The directory name sets the bundle name. Set the window title separately in `windowOptions`. If you see “Script not found”, check which package.json your terminal is using.",
    ],
    links: [
      { title: "Create a project", id: "api-cli-checkout--create-app" },
      { title: "Edit the counter", id: "edit-counter" },
      { title: "Build a signed app", id: "shipping" },
      { title: "In the SDK checkout", id: "api-cli-checkout" },
      { title: "Starter tests", source: "tools/tests/create-app.test.ts" },
    ],
    sections: [
      { key: "develop", title: "Test, edit and package", entries: [
        command({
          script: "check", source: "tools/starters/scripts.ts", summary: "Type-check the project, then run its Bun tests without opening a window.",
          note: "The starter mounts the app in memory and checks a button press. If an edit changes the label or action, update tests/App.test.ts alongside it.",
          details: ["Type errors stop the command before the tests run. Fix the first diagnostic, or regenerate stale native bindings with `bun run modules` in a project that declares modules."],
          links: [{ title: "Generated test", source: "tools/starters/starter.ts" }],
        }, "Generated project"),
        command({
          script: "dev", source: "tools/cli/dev.ts", effect: "Opens a window", summary: "Start the debug host and watch this project’s app entry for edits.",
          usage: "[--inspect | --inspect-sources] [--help]", args: "--inspect",
          note: "Interactive only. Press Add one in the counter and edit its caption. The open window keeps the count. Close it or press Control-C to stop.",
          details: [
            "The script selects the project’s App file. The counter builds the stock host first. The Reading starter links its declared modules. Restart after editing Swift, changing window options or regenerating bindings.",
            "Use `--inspect` to allow local inspection, or `--inspect-sources` to include source locations where available. Run the Inspector client from a separate SDK checkout terminal. A missing entry usually means the script and the App filename no longer agree.",
          ],
          links: [{ title: "Run a demo in the checkout", id: "api-cli-checkout--dev" }, { title: "Inspect the running app", id: "api-cli-checkout--inspect" }, { title: "State during edits", id: "refresh" }],
        }, "Generated project"),
        command({
          script: "build", source: "tools/cli/build.ts", summary: "Package src/main.ts as a locally signed app. Building alone leaves the desktop unchanged.",
          usage: "[--jsc] [--all-native] [--open] [--help]", args: "--jsc",
          note: "For MyCounter the result is dist/jsc/MyCounter.app. Omit the runtime flag for dist/MyCounter.app with Bun. The two outputs can coexist.",
          details: [
            "The starter supplies `--project . --dist` and adds `--solid` for Solid. Keep the folder name to 1–80 letters, digits or hyphens starting with a letter. Use `--open` only to launch the finished bundle on your own desktop.",
            "If JavaScriptCore rejects a Bun or Node dependency, move that operation into a Swift service or use the default build. Use `--all-native` if your renderer constructs view names dynamically and needs the full set of built-in controls.",
            signed,
          ], links: [{ title: "Build from the checkout", id: "api-cli-checkout--build" }, ...release],
        }, "Generated project"),
      ] },
      { key: "extend", title: "Add native views and Swift-owned panels", entries: nativeTools(true) },
    ],
  };
}
