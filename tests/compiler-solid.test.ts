import { expect, test } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { EventID } from "@glasswave/core";
import { createComponent, createRoot } from "@glasswave/solid";
import { compileSolid, type SolidApp } from "@glasswave/solid/compiler";
import { createSolidReload } from "../packages/solid/tools/refresh";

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
    /** @jsxImportSource @glasswave/solid */
    import { createSignal, Show } from "solid-js";
    import { createStore } from "solid-js/store";
    import { Button, VStack, Text, WebView, MetalView } from "@glasswave/solid";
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

test("Solid refresh keeps signal state and handlers across JSX changes and broken saves", () => fixture(async dir => {
  const entry = dir + "/App.tsx";
  const child = dir + "/Counter.tsx";
  const component = (label: string) => `
    import { createSignal } from "solid-js";
    import { createStore } from "solid-js/store";
    import { Button } from "@glasswave/solid";
    export function Counter() {
      const [count, set] = createSignal(0);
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
    expect(ui.errors).toEqual([]);
  } finally { ui.unmount(); }
}));
