import { nativePackage } from "../../packages/core/src/native-paths";
import { reading } from "./reading";
import { vendor } from "./scripts";

export type Adapter = "appkit" | "react" | "solid";

const appkit = `import { column, createHotState, NSButton, NSTextField } from "@foreign-views/appkit";

export const windowOptions = { title: "Counter", width: 340, height: 240 };

export default function App() {
  const count = createHotState("count", 0);
  const label = new NSTextField({
    text: String(count.value), size: 40, weight: "bold",
  });
  const add = new NSButton({
    title: "Add one", prominent: true,
    onPress() { label.stringValue = String(++count.value); },
  });
  return column([label, add], { align: "center", padding: 48, spacing: 18 });
}
`;

function jsx(solid: boolean) {
  const view = solid ? "solid" : "react";
  const state = solid ? "createHotSignal" : "useHotState";
  return (solid ? "/** @jsxImportSource @foreign-views/solid */\n" : "") + `import { ${state} } from "@foreign-views/${view}";
import { Button, Text, VStack } from "@foreign-views/swiftui/${view}";

export const windowOptions = { title: "Counter", width: 340, height: 240 };

export default function App() {
  const [count, setCount] = ${state}("count", 0);
  return (
    <VStack spacing={18}>
      <Text size={40} weight="bold" digits numeric>{${solid ? "count()" : "count"}}</Text>
      <Button prominent onPress={() => setCount(n => n + 1)}>Add one</Button>
    </VStack>
  );
}
`;
}

function entry(adapter: Adapter) {
  const launch = adapter === "appkit" ? "" : 'import { launch } from "@foreign-views/core";\n';
  const react = adapter === "react" ? 'import { createElement } from "react";\n' : "";
  const app = adapter === "react" ? "createElement(App)" : "App";
  const run = `runApp(windowOptions, ${app})`;
  return `${launch}${react}import { runApp } from "@foreign-views/${adapter}";
import App, { windowOptions } from "./App";

${launch ? "launch(() => " + run + ")" : run};
`;
}

function test(adapter: Adapter) {
  const start = `import { expect, test } from "bun:test";
import { mount } from "@foreign-views/${adapter}/testing";
`;
  if (adapter === "appkit") return start + `import App from "../src/App";

test("pressing Add one updates the existing label", () => {
  const root = mount(App());
  try {
    const label = root.nodes().find(n => n.input.text === "0")!;
    const add = root.nodes().find(n => n.input.title === "Add one")!;
    root.send(add, "native", '{"name":"onPress"}');
    expect(label.input.text).toBe("1");
    expect(root.commits[1].commands).toBe(1);
    expect(root.errors).toEqual([]);
  } finally { root.unmount(); }
});
`;
  const imports = adapter === "solid" ? `import { resolve } from "node:path";
import { compileSolid } from "@foreign-views/solid/compiler";

const { app } = await compileSolid<typeof import("../src/App")>(resolve(import.meta.dir, "../src/App.tsx"));
` : `import { createElement } from "react";
import App from "../src/App";
`;
  return start + imports + `
test("pressing Add one updates the existing label", () => {
  const root = mount(${adapter === "solid" ? "app.default" : "createElement(App)"});
  try {
    expect(root.labels()).toContain("0");
    root.send("Add one", "press");
    expect(root.labels()).toContain("1");
    expect(root.commits[1].commands).toBe(1);
    expect(root.errors).toEqual([]);
  } finally { root.unmount(); }
});
`;
}

export function starter(adapter: Adapter, name: string, swiftui = false) {
  const file = adapter === "appkit" ? "src/App.ts" : "src/App.tsx";
  const binding = adapter === "appkit" ? "" : "/" + adapter;
  const code = adapter === "appkit" ? appkit : jsx(adapter === "solid");
  const steps = swiftui ? `This reading tracker uses SwiftUI Stepper, Gauge and Toggle. Change the page,
switch between percentage and pages left, then edit \`${file}\`. The page and
display setting survive the edit. Restart after changing window options or native code.

The SwiftUI declarations are in \`src/native/module.json\`. The SDK scanner shows
the starting calls. This project adds ordered modifiers for the gauge, stepper
and switch. Regenerate TypeScript and restart after editing the JSON.

\`\`\`sh
bun run swiftui Stepper Gauge Toggle --emit
bun run swiftui --html > SwiftUI.html
bun run modules
\`\`\`

Commit the declarations and generated TypeScript together. Each build checks
the Swift calls against the installed SDK.` : `Click **Add one**, then edit \`${file}\`. Try changing the label on the button.
The window stays open and the counter retains its value. Restart after changing
window options or native code. The Inspector is optional and off by default.`;
  return {
    [file]: code.replace('title: "Counter"', "title: " + JSON.stringify(name)),
    "src/main.ts": entry(adapter),
    "tests/App.test.ts": test(adapter),
    ...(swiftui ? reading(adapter,name) : {}),
    ".gitignore": "node_modules/\n.build/\n.swiftpm/\ndist/\n.DS_Store\n",
    "README.md": `# ${name}

This is a native macOS project using ${adapter === "appkit" ? swiftui ? "SwiftUI and TypeScript" : "AppKit and TypeScript" : (adapter === "react" ? "React" : "Solid") + " and TypeScript"}.
Use macOS 26 or newer with Bun and a Swift toolchain that includes the macOS 26 SDK.

\`\`\`sh
bun install --ignore-scripts
bun run check
bun run dev
\`\`\`

${steps}

Import \`Button\` and \`Text\` from \`@foreign-views/swiftui${binding}\`,
\`Sidebar\` and \`Toolbar\` from \`@foreign-views/appkit${binding}\`,
and \`MetalView\` from \`@foreign-views/metal${binding}\`.
Use \`@foreign-views/${adapter}\` for \`runApp\` and state helpers.

\`\`\`sh
bun run build
open dist/*.app
\`\`\`

To package the same app using the system JavaScriptCore framework, run
\`bun run build --jsc\` and \`open dist/jsc/*.app\`. Keep the Bun build for Node
imports and Bun APIs. See [the runtime guide](https://github.com/851-labs/foreign-views/blob/main/docs/standalone.md).

Each bundle is signed locally for development. To change its name, use a project
directory named with letters, digits and hyphens, starting with a letter. The
window title is set in \`${file}\`. Commit your Bun lockfile and the source under
\`${vendor}\`. The SDK includes the TypeScript workspaces, build tools
and Swift package at \`${vendor}/${nativePackage}\`. You can move the
project without the original SDK checkout.

Use [a native module](https://github.com/851-labs/foreign-views/blob/main/docs/modules.md)
to add a control. Run \`bun run appkit --html > AppKit.html\` to select AppKit
properties and preview code offline. For SwiftUI calls, use
\`bun run swiftui --html > SwiftUI.html\`. Keep your own declarations in
\`src/native/module.json\`. List \`./src/native\` in \`foreign-views.json\` at the project
root, then run \`bun run modules\` after changing a declaration. This updates
\`src/foreign-views.generated.ts\` beside \`src/main.ts\`.
`,
  };
}
