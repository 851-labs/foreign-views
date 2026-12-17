// The starter adds styles to a pinned "bun run swiftui Stepper Gauge Toggle
// --emit" declaration. Project creation stays independent of the SDK scan.
import { generateTypeScript, parseModule } from "@foreign-views/core/generator";
import declaration from "./reading-module.json";
import type { Adapter } from "./starter";

const common = `
export const windowOptions = {
  title: "__NAME__", width: 460, height: 316, minWidth: 426, minHeight: 306,
  appearance: "light" as const, background: 0xf5f5f1, host: "swiftui" as const,
  requires: requiredViews,
};

const total = 120;
const ocean = 0x186d67;
const ink = 0x173534;
const clamp = (n: number) => Math.max(0, Math.min(total, n));
const progress = (page: number, left: boolean) =>
  left ? (total - page) + " left" : Math.round(100 * page / total) + "%";
const nextLabel = (page: number) =>
  page === total ? "Finished" : "Read to page " + clamp(page + 10);
`;

const appkit = `import { batch, createHotState } from "@foreign-views/appkit";
import { Button, Divider, HStack, Spacer, Symbol, Text, VStack } from "@foreign-views/swiftui";
import {
  SystemGaugeView, SystemStepperView, SystemToggleView, requiredViews,
} from "./foreign-views.generated";
${common}
export default function App() {
  const state = createHotState("reading", { page: 48, left: false }).value;
  const summary = new Text("", { digits: true, size: 24, weight: "semibold", color: ocean });
  const gauge = new SystemGaugeView({ value: 0 }, {
    label: new Text("Reading progress", { size: 12, color: ocean }),
  });
  const stepper = new SystemStepperView({
    title: "Page", value: state.page,
    onChange(page) { state.page = clamp(page); update(); },
  });
  const toggle = new SystemToggleView({
    title: "Show pages left", isOn: state.left,
    onChange(left) { state.left = left; update(); },
  });
  const reset = new Button({
    label: "Start over", onPress() { state.page = 0; update(); },
  });
  const advance = new Button({
    label: "Next", prominent: true, tint: ocean, shortcut: "return",
    onPress() { state.page = clamp(state.page + 10); update(); },
  });

  function update() {
    const { page, left } = state;
    batch(() => {
      summary.setText(progress(page, left));
      gauge.set({ value: page / total });
      stepper.set({ title: "Page " + page, value: page });
      toggle.set({ isOn: left });
      reset.set({ disabled: page === 0 });
      advance.set({ label: nextLabel(page), disabled: page === total });
    });
  }
  update();

  return new VStack([
    new HStack([
      new Symbol({ icon: "sailboat.fill", symbolSize: 24, width: 50, height: 58,
        color: 0xe2f7ea, background: ocean, radius: 9 }),
      new VStack([
        new Text("CURRENT BOOK", { weight: "semibold", tracking: 1, size: 10, color: ocean }),
        new Text("The Long Crossing", { weight: "bold", size: 20 }),
        new Text(total + " pages", { size: 12, color: 0x536a66 }),
      ], { align: "leading", spacing: 2 }),
      new Spacer(), summary,
    ], { spacing: 14 }),
    gauge,
    new HStack([stepper, new Spacer(), toggle]),
    new Divider(),
    new HStack([reset, new Spacer(), advance]),
  ], { maxWidth: 510, spacing: 20, insetX: 26, top: 28, color: ink });
}
`;

function jsx(solid: boolean) {
  const page = solid ? "page()" : "page";
  const left = solid ? "left()" : "left";
  const state = solid ? "createHotSignal" : "useHotState";
  const source = solid ? "solid" : "react";
  return (solid ? "/** @jsxImportSource @foreign-views/solid */\n" : "") + `import { nativeComponent, ${state} } from "@foreign-views/${source}";
import { Button, Divider, HStack, Spacer, Symbol, Text, VStack } from "@foreign-views/swiftui/${source}";
import {
  SystemGauge, SystemStepper, SystemToggle, requiredViews,
} from "./foreign-views.generated";
${common}
const Gauge = nativeComponent(SystemGauge);
const Stepper = nativeComponent(SystemStepper);
const Toggle = nativeComponent(SystemToggle);

export default function App() {
  const [page, setPage] = ${state}("page", 48);
  const [left, setLeft] = ${state}("left", false);
  return (
    <VStack maxWidth={510} spacing={20} insetX={26} top={28} color={ink}>
      <HStack spacing={14}>
        <Symbol icon="sailboat.fill" symbolSize={24} width={50} height={58}
          color={0xe2f7ea} background={ocean} radius={9} />
        <VStack align="leading" spacing={2}>
          <Text weight="semibold" tracking={1} size={10} color={ocean}>CURRENT BOOK</Text>
          <Text weight="bold" size={20}>The Long Crossing</Text>
          <Text size={12} color={0x536a66}>{total + " pages"}</Text>
        </VStack>
        <Spacer />
        <Text digits size={24} weight="semibold" color={ocean}>{progress(${page}, ${left})}</Text>
      </HStack>
      <Gauge value={${page} / total}
        slots={{ label: <Text size={12} color={ocean}>Reading progress</Text> }} />
      <HStack>
        <Stepper title={"Page " + ${page}} value={${page}} onChange={n => setPage(clamp(n))} />
        <Spacer />
        <Toggle title="Show pages left" isOn={${left}} onChange={v => setLeft(v)} />
      </HStack>
      <Divider />
      <HStack>
        <Button label="Start over" disabled={${page} === 0} onPress={() => setPage(0)} />
        <Spacer />
        <Button label={nextLabel(${page})} disabled={${page} === total}
          prominent tint={ocean} shortcut="return" onPress={() => setPage(n => clamp(n + 10))} />
      </HStack>
    </VStack>
  );
}
`;
}

function test(adapter: Adapter) {
  const imports = {
    appkit: 'import App from "../src/App";',
    react: 'import { createElement } from "react";\nimport App from "../src/App";',
    solid: `import { resolve } from "node:path";
import { compileSolid } from "@foreign-views/solid/compiler";

const { app } = await compileSolid<typeof import("../src/App")>(resolve(import.meta.dir, "../src/App.tsx"));`,
  };
  const element = { appkit:"App()", react:"createElement(App)", solid:"app.default" };
  return `import { expect, test } from "bun:test";
import { mount } from "@foreign-views/${adapter}/testing";
${imports[adapter]}

test("edits stay in sync with the gauge and respect both page limits", () => {
  const root = mount(${element[adapter]});
  const control = (type: string) => root.nodes("native").find(n => n.sent.nativeType === "system." + type + "@1")!;
  const read = (type: string) => JSON.parse(control(type).sent.nativeConfig as string);
  function edit(type: string, value: number | boolean, revision: number) {
    root.send(control(type), "native", JSON.stringify({ name: "onChange", value }), revision);
  }
  try {
    expect(root.labels()).toContain("40%");
    expect(read("gauge").value).toBe(48 / 120);
    edit("stepper", 49, 1);
    edit("toggle", true, 1);
    expect(root.labels()).toContain("71 left");
    root.send("Read to page 59", "press");
    expect(read("stepper").value).toBe(59);
    expect(read("gauge").value).toBe(59 / 120);
    edit("stepper", 121, 2);
    expect(read("stepper").value).toBe(120);
    expect(root.control("Finished").input.disabled).toBe(true);
    root.send("Start over", "press");
    edit("stepper", -1, 3);
    expect(read("stepper").value).toBe(0);
    expect(root.labels()).toContain("120 left");
    expect(read("gauge").value).toBe(0);
    expect(root.errors).toEqual([]);
  } finally { root.unmount(); }
});
`;
}

export function reading(adapter: Adapter, name: string) {
  const file = adapter === "appkit" ? "src/App.ts" : "src/App.tsx";
  return {
    [file]: (adapter === "appkit" ? appkit : jsx(adapter === "solid")).replace("__NAME__",name),
    "foreign-views.json": '{ "modules": ["./src/native"] }\n',
    "src/native/module.json": JSON.stringify(declaration,null,2) + "\n",
    "src/foreign-views.generated.ts": generateTypeScript([parseModule(declaration)]),
    "tests/App.test.ts": test(adapter),
  };
}
