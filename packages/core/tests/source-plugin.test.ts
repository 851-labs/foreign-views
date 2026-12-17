import { expect, test } from "bun:test";
import { transformSync } from "@babel/core";
import { resolve } from "node:path";
import { sourcePlugins } from "@foreign-views/core/source-plugin";

// Only plugin selection consults the environment. Restore it synchronously
// before running Babel, which also has its own NODE_ENV-dependent behavior.
function plugins(file: string, mode = "development", inspect = "1", sources = "1") {
  const flags = { NODE_ENV: mode, FOREIGN_VIEWS_INSPECT: inspect, FOREIGN_VIEWS_INSPECT_SOURCES: sources };
  const saved = Object.keys(flags).map(key => [key, process.env[key]] as const);
  try {
    Object.assign(process.env, flags);
    return sourcePlugins(resolve(file));
  } finally {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

function annotate(file: string, source: string) {
  return transformSync(source, {
    babelrc: false, configFile: false, parserOpts: { plugins: ["jsx", "typescript"] },
    plugins: plugins(file),
  })!.code!;
}

test("source locations require a development JSX file and both inspector permissions", () => {
  expect(plugins("App.tsx", "production")).toEqual([]);
  expect(plugins("App.jsx", "development", "0")).toEqual([]);
  expect(plugins("App.tsx", "development", "1", "0")).toEqual([]);
  expect(plugins("App.ts")).toEqual([]);
});

test("the Babel pass follows named and namespace imports from each toolkit in both renderers", () => {
  for (const renderer of ["react", "solid"]) {
    for (const [toolkit, name] of [["swiftui", "Text"], ["appkit", "Sidebar"], ["metal", "MetalView"]]) {
      const pkg = `@foreign-views/${toolkit}/${renderer}`;
      const output = annotate("views/Panel.tsx", `import { ${name} as Control } from "${pkg}";
import * as UI from "${pkg}";
const content = <UI.${name}>
  <Control />
</UI.${name}>;`);
      expect(output).toContain(`<UI.${name} sourceLocation="views/Panel.tsx:3:17">`);
      expect(output).toContain('<Control sourceLocation="views/Panel.tsx:4:3" />');
    }
  }
});

test("native wrappers resolve renderer factories in their declaration scope", () => {
  const output = annotate("Panel.tsx", `import { nativeComponent as native } from "@foreign-views/react";
import * as Solid from "@foreign-views/solid";
const Meter = native(spec);
const Gauge = Solid.nativeComponent(spec);
function Panel(native, Solid) {
  return <Meter><Gauge /></Meter>;
}`);
  expect(output).toContain('<Meter sourceLocation="Panel.tsx:6:10">');
  expect(output).toContain('<Gauge sourceLocation="Panel.tsx:6:17" />');
});

test("renderer roots, plain TypeScript constructors and mismatched toolkits are not JSX bindings", () => {
  const output = annotate("Panel.tsx", `import * as React from "@foreign-views/react";
import { Text as Old } from "@foreign-views/solid";
import { Text as Plain } from "@foreign-views/swiftui";
import { Button } from "@foreign-views/appkit/react";
import * as UI from "@foreign-views/swiftui/solid";
import { nativeComponent } from "@foreign-views/metal/react";
const Wrapper = nativeComponent(spec);
const Dynamic = React[nativeComponent](spec);
const panel = <><React.VStack /><Old /><Plain /><Button /><UI.MetalView /><Wrapper /><Dynamic /></>;`);
  expect(output).not.toContain("sourceLocation");
});

test("unrelated JSX, shadowed bindings and local wrappers keep their own props", () => {
  const output = annotate("views/Panel.tsx", `import * as UI from "@foreign-views/swiftui/react";
import { Text } from "@foreign-views/swiftui/solid";
import { nativeComponent } from "./other";
import * as Other from "./other";
const Custom = nativeComponent(spec);
function Wrapper(Text) {
  return <><Text /><div /><Other.Text /><Custom /><UI.Unknown /><UI.Theme.Text /><svg:path /></>;
}
const panel = <Wrapper />;`);
  expect(output).not.toContain("sourceLocation");
});

test("source annotations do not reveal parent directories or overlong workspace paths", () => {
  for (const path of ["../private/Editor.jsx", "long/".repeat(45) + "Editor.jsx"]) {
    const output = annotate(path, 'import { Text } from "@foreign-views/swiftui/react";\n<Text />');
    expect(output).toContain('sourceLocation="Editor.jsx:2:1"');
  }
});
