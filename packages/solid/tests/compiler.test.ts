import { expect, test } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { EventID } from "@foreign-views/core";
import { createComponent, createRoot } from "@foreign-views/solid";
import type { mount } from "@foreign-views/solid/testing";
import { compileSolid, type SolidApp } from "@foreign-views/solid/compiler";
import { createSolidReload } from "../tools/refresh";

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
    import { Button, VStack, Text, WebView, MetalView } from "@foreign-views/solid";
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
    import { Button } from "@foreign-views/solid";
    import { mount } from "@foreign-views/solid/testing";
    export function renderCounter() {
      return mount(() => {
        const [count, setCount] = createSignal(0);
        return <Button onPress={() => setCount(n => n + 1)}>Count {count()}</Button>;
      });
    }
  `);
  const { app } = await compileSolid<{ renderCounter(): ReturnType<typeof mount> }>(entry);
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
    import { Button } from "@foreign-views/solid";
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
    import { Text } from "@foreign-views/solid";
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
      import { Text } from "@foreign-views/solid";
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
