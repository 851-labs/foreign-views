import { expect, spyOn, test } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { resolve } from "node:path";
import * as core from "@foreign-views/core";
import * as watch from "@foreign-views/core/watch";
import { EventID } from "@foreign-views/core";
import { Toolbar } from "@foreign-views/appkit/solid";
import { MetalView } from "@foreign-views/metal/solid";
import { Button } from "@foreign-views/swiftui/solid";
import { createComponent, createRoot } from "@foreign-views/solid";
import type { mount } from "@foreign-views/solid/testing";
import { buildSolid, compileSolid, type SolidApp } from "@foreign-views/solid/compiler";
import { devSolid, runSolid } from "@foreign-views/solid/dev";
import { createSolidReload } from "../src/refresh";
import { runIsolatedTest } from "../../../tools/check/coverage";

async function fixture(run: (dir: string) => Promise<void>) {
  await mkdir(".build", { recursive: true });
  const dir = await mkdtemp(resolve(".build/solid-test-"));
  try { await run(dir); }
  finally { await rm(dir, { recursive: true, force: true }); }
}

function host() {
  const errors: unknown[] = [];
  const root = createRoot(() => {}, error => errors.push(error));
  const mount = (app: SolidApp) => root.render(() => createComponent(app.default, {}));
  const find = (kind: string) => [...root.tree.mounted.values()].find(node => node.kind === kind)!;
  const press = () => root.dispatch([{ id: find("button").id, event: EventID.press, number: 0, text: "" }]);
  return { ...root, mount, find, press, errors };
}

test("Solid TSX shares the client graph with stores, reactive props, children and inline assets", () => fixture(async dir => {
  await Bun.write(dir + "/fx.metal", "fragment float4 demo()");
  await Bun.write(dir + "/page.html", "<p>Δ</p>");
  await Bun.write(dir + "/App.tsx", `
    /** @jsxImportSource @foreign-views/solid */
    import { createSignal, Show } from "solid-js";
    import { createStore } from "solid-js/store";
    import { Button, VStack, Text, WebView } from "@foreign-views/swiftui/solid";
    import { MetalView } from "@foreign-views/metal/solid";
    import shader from "./fx.metal" with { type: "text" };
    import html from "./page.html" with { type: "text" };
    export const windowOptions = { title: "Signals", width: 340, height: 280 };
    export default function App() {
      const [n, set] = createSignal<number>(0);
      const [store, update] = createStore({ value: "off" });
      return <VStack spacing={n() + 1}>
        <Text>Level {n()} · {store.value}</Text>
        <Button onPress={() => { set(n() + 1); update("value", "on"); }}>Next</Button>
        <Show when={n()}><MetalView shader={shader}/></Show>
        <WebView html={html} />
      </VStack>;
    }
  `);
  const { app, files } = await compileSolid(dir + "/App.tsx");
  expect(files).toEqual(new Set([dir + "/App.tsx", dir + "/fx.metal", dir + "/page.html"]));
  const ui = host();
  try {
    ui.mount(app);
    expect(ui.errors).toEqual([]);
    const label = ui.find("text");
    expect(label.props.text).toBe("Level 0 · off");
    expect(ui.find("web").props.html).toBe("<p>Δ</p>");
    expect(ui.find("metal")).toBeUndefined();
    ui.press();
    expect(ui.find("text")).toBe(label);
    expect(label.props.text).toBe("Level 1 · on");
    expect(ui.find("vstack").props.spacing).toBe(2);
    expect(ui.find("metal").props.shader).toBe("fragment float4 demo()");
    expect(ui.errors).toEqual([]);
  } finally { ui.unmount(); }
}));

test("compiled JSX and the testing adapter share one Solid context", () => fixture(async dir => {
  const entry = dir + "/Counter.tsx";
  await Bun.write(entry, `
    import { createSignal } from "solid-js";
    import { Button } from "@foreign-views/swiftui/solid";
    import { mount } from "@foreign-views/solid/testing";
    export { Button };
    export { Toolbar } from "@foreign-views/appkit/solid";
    export { MetalView } from "@foreign-views/metal/solid";
    export function renderCounter() {
      return mount(() => {
        const [count, setCount] = createSignal(0);
        return <Button onPress={() => setCount(n => n + 1)}>Count {count()}</Button>;
      });
    }
  `);
  const { app } = await compileSolid<{
    Button: typeof Button; Toolbar: typeof Toolbar; MetalView: typeof MetalView;
    renderCounter(): ReturnType<typeof mount>;
  }>(entry);
  expect(app.Button).toBe(Button);
  expect(app.Toolbar).toBe(Toolbar);
  expect(app.MetalView).toBe(MetalView);
  const ui = app.renderCounter();
  try {
    const button = ui.control("Count 0");
    ui.send(button, "press");
    expect(ui.control("Count 1")).toBe(button);
    expect(ui.errors).toEqual([]);
  } finally { ui.unmount(); }
}));

test("Solid refresh keeps signal state and handlers across JSX changes and broken saves", () => fixture(async dir => {
  const entry = dir + "/App.tsx";
  const child = dir + "/Counter.tsx";
  const model = dir + "/model.ts";
  await Bun.write(model, "export const initial = () => 0;");
  const component = (label: string) => `
    import { createSignal } from "solid-js";
    import { createStore } from "solid-js/store";
    import { Button } from "@foreign-views/swiftui/solid";
    import { initial } from "./model";
    export function Counter() {
      const [count, set] = createSignal(initial());
      const [state, update] = createStore({ mode: "idle" });
      return <Button onPress={() => { set(count() + 1); update("mode", "on"); }}>
        ${label} {count()} {state.mode}
      </Button>;
    }
  `;
  await Bun.write(entry, `
    import { Counter } from "./Counter";
    export const windowOptions = { title: "Counter", width: 220, height: 150 };
    export default function Demo() { return <Counter />; }
  `);
  await Bun.write(child, component("before"));
  const ui = host();
  const reload = createSolidReload(entry, ui.mount);
  const label = () => ui.find("button").props.label;
  try {
    await reload();
    expect(ui.errors).toEqual([]);
    ui.press();
    expect(label()).toBe("before 1 on");
    await Bun.write(child, component("edited"));
    await reload();
    if (process.env.NODE_ENV === "production") {
      // Production Solid has no refresh proxies. A full replacement must
      // still work when the parent shell exports NODE_ENV=production.
      expect(label()).toBe("edited 0 idle");
      ui.press();
      expect(label()).toBe("edited 1 on");
      expect(ui.errors).toEqual([]);
      return;
    }
    expect(label()).toBe("edited 1 on");
    await Bun.write(child, "export function Counter() { return <Button>unfinished");
    await expect(reload()).rejects.toThrow("Counter.tsx");
    ui.press();
    expect(label()).toBe("edited 2 on");
    await Bun.write(child, component("broken") + 'throw Error("evaluation failed");');
    await expect(reload()).rejects.toThrow("evaluation failed");
    expect(label()).toBe("edited 2 on");
    await Bun.write(child, component("recovered"));
    await reload();
    expect(label()).toBe("recovered 2 on");
    ui.press();
    expect(label()).toBe("recovered 3 on");
    // A changed helper must take effect. The new owner should then
    // survive subsequent compatible JSX edits like the original one.
    await Bun.write(model, "export const initial = () => 10;");
    await reload();
    expect(label()).toBe("recovered 10 idle");
    ui.press();
    await Bun.write(child, component("updated"));
    await reload();
    expect(label()).toBe("updated 11 on");
    expect(ui.errors).toEqual([]);
  } finally { ui.unmount(); }
}));

test("unregistered Solid roots remount, invalid exports leave the previous view usable", () => fixture(async dir => {
  const entry = dir + "/App.tsx";
  const app = (title: string) => `
    import { Text } from "@foreign-views/swiftui/solid";
    export const windowOptions = { title: "Example", width: 240, height: 180 };
    export default () => {
      const title = "${title}";
      return <Text>{title}</Text>;
    };
  `;
  const ui = host();
  const reload = createSolidReload(entry, ui.mount);
  try {
    await Bun.write(entry, app("first"));
    await reload();
    await Bun.write(entry, "export default () => null;");
    await expect(reload()).rejects.toThrow("windowOptions");
    expect(ui.find("text").props.text).toBe("first");
    await Bun.write(entry, app("second"));
    await reload();
    expect(ui.find("text").props.text).toBe("second");
    expect(ui.errors).toEqual([]);
  } finally { ui.unmount(); }
}));

test("a failed Solid setup is never used as the patch target for a later save", () => fixture(async dir => {
  const entry = dir + "/App.tsx";
  let ui: ReturnType<typeof createRoot> | undefined;
  const reload = createSolidReload(entry, (app, onError) => {
    ui ??= createRoot(() => {}, onError);
    ui.render(() => createComponent(app.default, {}));
  });
  const save = async (body: string) => {
    await Bun.write(entry, `
      import { Text } from "@foreign-views/swiftui/solid";
      export const windowOptions = { title: "Recovery", width: 240, height: 180 };
      export default function Demo() { ${body} }
    `);
    await reload();
  };
  const fail = 'throw Error("bad setup");';
  const text = () => ui?.tree.root.children[0]?.props.text;
  try {
    await expect(save(fail)).rejects.toThrow("bad setup");
    await save("return <Text>first</Text>;");
    expect(text()).toBe("first");
    await expect(save(fail)).rejects.toThrow("bad setup");
    expect(text()).toBe("first");
    await save("return <Text>recovered</Text>;");
    expect(text()).toBe("recovered");
    await save("return <Text>updated</Text>;");
    expect(text()).toBe("updated");
  } finally { ui?.unmount(); }
}));

test("production Solid renders compiled TSX without registering refresh proxies", () => {
  runIsolatedTest(import.meta.dir + "/production.isolated.ts", { NODE_ENV: "production" });
});

test("buildSolid produces a standalone counter using the production client", () => fixture(async dir => {
  const entry = dir + "/main.tsx";
  const output = dir + "/counter";
  await Bun.write(entry, `
    import { createSignal, DEV } from "solid-js";
    import { Button } from "@foreign-views/swiftui/solid";
    import { mount } from "@foreign-views/solid/testing";
    const ui = mount(() => {
      const [count, set] = createSignal(0);
      return <Button onPress={() => set(n => n + 1)}>Add {count()}</Button>;
    });
    ui.send("Add 0", "press");
    console.log(process.env.NODE_ENV, Boolean(DEV), ui.control("Add 1").sent.label);
    ui.unmount();
  `);
  const graph = await buildSolid(entry, output);
  const files = Object.keys(graph!.inputs);
  expect(files.some(file => file.endsWith("solid-js/dist/solid.js"))).toBeTrue();
  expect(files.some(file => file.includes("@babel/") || file.endsWith("solid-js/dist/dev.js"))).toBeFalse();
  const result = Bun.spawnSync([output], { cwd: dir, timeout: 5000, stdout: "pipe", stderr: "pipe" });
  expect(result.stderr.toString()).toBe("");
  expect(result.exitCode).toBe(0);
  expect(result.stdout.toString().trim()).toBe("production false Add 1");
}), 20000);

// Exercise the launcher and renderer together, replacing the native event loop.
function testWindow() {
  const reports: unknown[] = [];
  let root!: core.RendererRoot<unknown>;
  const open: typeof core.openRuntime = (_, create) => {
    const report = (error: unknown) => { reports.push(error); };
    const app = create(() => {}, report);
    root = app;
    return { render: app.render, close: app.unmount, report };
  };
  return { open, reports, get root() { return root; } };
}

test("runSolid validates exports before opening a window and renders compiled core imports", () => fixture(async dir => {
  const entry = dir + "/App.tsx";
  const ui = testWindow();
  using open = spyOn(core, "openRuntime").mockImplementation(ui.open);
  await Bun.write(entry, "export default () => null;");
  await expect(runSolid(entry)).rejects.toThrow("windowOptions");
  expect(open).not.toHaveBeenCalled();
  await Bun.write(entry, `
    import { version } from "@foreign-views/core";
    import { Text } from "@foreign-views/swiftui/solid";
    export const windowOptions = { title: "Schema", width: 240, height: 180 };
    export default function Schema() { return <Text>{version}</Text>; }
  `);
  const window = await runSolid(entry);
  try {
    expect(open).toHaveBeenCalledWith({ title: "Schema", width: 240, height: 180 }, createRoot, "solid");
    expect(ui.root.tree.root.children[0].sent.text).toBe(String(core.version));
    expect(ui.reports).toEqual([]);
  } finally { window.close(); }
  expect(ui.root.tree.root.children).toHaveLength(0);
}));

test("devSolid routes errors to the live window and remounts on a declined update", () => fixture(async dir => {
  const entry = dir + "/App.tsx";
  const ui = testWindow();
  let active = true;
  using open = spyOn(core, "openRuntime").mockImplementation(ui.open);
  using errors = spyOn(console, "error").mockImplementation(() => {});
  // Drive saves explicitly to avoid relying on filesystem timing.
  using watcher = spyOn(watch, "watchSources").mockImplementation(() => () => { active = false; });
  const stop = devSolid(entry);
  const [path, tag, reload, report] = watcher.mock.calls[0];
  const save = async (source: string) => {
    await Bun.write(entry, source);
    try { await reload(new Set(), () => active); }
    catch (error) { report(error); }
  };
  const app = (title: string, decline = false) => `
    import { createSignal } from "solid-js";
    import { Button } from "@foreign-views/swiftui/solid";
    ${decline ? "if (import.meta.hot) import.meta.hot.decline();" : ""}
    export const windowOptions = { title: "Counter", width: 280, height: 200 };
    export default function Counter() {
      const [count, setCount] = createSignal(0);
      function press() {
        if (count()) throw Error("Already pressed");
        setCount(1);
      }
      return <Button onPress={press}>${title} {count()}</Button>;
    }
  `;
  try {
    expect([path, tag]).toEqual([entry, "solid-refresh"]);
    await save("export default () => null;");
    expect(String(errors.mock.calls[0][0])).toContain("windowOptions");
    expect(open).not.toHaveBeenCalled();
    await save(app("Original"));
    const button = ui.root.tree.root.children[0];
    const press = () => ui.root.dispatch([{ id: button.id, event: EventID.press, number: 0, text: "" }]);
    press();
    expect(button.sent.label).toBe("Original 1");
    press();
    expect(ui.reports.map(String)).toEqual(["Error: Already pressed"]);
    await save("export default () => null;");
    expect(String(ui.reports.at(-1))).toContain("windowOptions");
    expect(ui.root.tree.root.children[0]).toBe(button);
    await save(app("Restarted", true));
    expect(ui.reports.at(-1)).toBe("");
    expect(ui.root.tree.root.children[0].sent.label).toBe("Restarted 0");
    expect(open).toHaveBeenCalledTimes(1);
    expect(errors).toHaveBeenCalledTimes(1);
  } finally { stop(); ui.root?.unmount(); }
  expect(active).toBeFalse();
}));
