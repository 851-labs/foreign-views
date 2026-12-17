import type { Adapter } from "./starter";

export const vendor = "vendor/foreign-views";

/** The generated package and the command reference share these entry points. */
export function starterScripts(adapter: Adapter) {
  const cli = "bun " + vendor + "/tools/cli/";
  return {
    dev: cli + "dev.ts src/" + (adapter === "appkit" ? "App.ts" : "App.tsx"),
    modules: cli + "modules.ts ./",
    swiftui: cli + "swiftui.ts",
    appkit: cli + "appkit.ts",
    embed: cli + "embed.ts",
    check: "tsc --noEmit && bun test ./tests",
    build: cli + "build.ts --project . --dist" + (adapter === "solid" ? " --solid" : ""),
  };
}
