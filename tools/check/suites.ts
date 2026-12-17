// The help screen and command reference use the same public suite names and options.
function suite<Name extends string>(group: string, name: Name, source: string, { flag = "", hint = "", debug = false } = {}) {
  return { group, name, source, flag, hint, debug, usage: flag && "[" + flag + "]" };
}

const host = { debug: true };
export const suites = [
  suite("Workspace", "coverage", "tools/check/coverage.ts", {
    flag: "--ts", hint: "Use --ts to run only the Bun tests and TypeScript coverage.",
  }),
  suite("Workspace", "docs", "tools/check/docs.ts", host),

  suite("Releases", "size", "tools/check/release/size.ts", {
    flag: "--all", hint: "Check both signed TinyWindow builds. Use --all to include every demo bundle.",
  }),
  suite("Releases", "bundles", "tools/check/release/bundles.ts"),
  suite("Releases", "jsc", "tools/check/release/bundles.ts"),
  suite("Releases", "embedded", "tools/check/release/embedded.ts"),
  suite("Projects", "projects", "tools/check/release/projects.ts", {
    flag: "--swiftui", hint: "Check counter starters by default. Use --swiftui for the Reading starters.",
  }),
  suite("Projects", "swiftpm", "tools/check/release/swiftpm.ts"),
  suite("Projects", "swift-consumer", "tools/check/release/swift-consumer.ts", {
    flag: "--github", hint: "Use --github to fetch the current commit from GitHub in place of the local SDK.",
  }),

  suite("Native", "appkit", "tools/check/native/appkit.ts"),
  suite("Native", "swiftui", "tools/check/native/swiftui.ts"),
  suite("Native", "native", "tools/check/native/host.ts", host),
  suite("Native", "loop", "tools/check/native/loop.ts", host),
  suite("Native", "controls", "tools/check/native/controls.ts", host),
  suite("Native", "initializers", "tools/check/native/initializers.ts", host),
  suite("Native", "pickers", "tools/check/native/pickers.ts", host),
  suite("Native", "modules", "tools/check/native/modules.ts", {
    ...host, flag: "--binding-rounds N", hint: "Choose a positive integer for N. The binding test runs once by default.",
  }),

  suite("Live edits", "refresh", "tools/check/refresh/react.ts", host),
  suite("Live edits", "solid-refresh", "tools/check/refresh/solid.ts", host),
  suite("Live edits", "appkit-refresh", "tools/check/refresh/appkit.ts", host),
  suite("Live edits", "static", "benchmarks/static/refresh.ts", host),
  suite("Apps", "folio", "tools/check/apps/folio.ts"),
  suite("Apps", "mail", "tools/check/apps/mail.ts", host),
  suite("Apps", "inspector", "tools/check/apps/inspector.ts", host),
] as const;
