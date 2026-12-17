import { expect, test } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { componentNames, describeComponent, toolkitFor, type ComponentName } from "@foreign-views/core/describe";
import { components } from "../src/component-data.generated";
import { HostTree, Instance } from "../src/tree";
import { EventID, schema } from "../src/schema";
import { mount as mountReact } from "@foreign-views/react/testing";
import { compileSolid } from "@foreign-views/solid/compiler";
import { mount as mountSolid } from "@foreign-views/solid/testing";

test("component descriptions cover the wire and callback names, including converted props", () => {
  for (const name of componentNames) {
    const { props, handlers, toolkit } = describeComponent(name);
    expect(toolkit).toBe(toolkitFor(name));
    for (const { wire } of [...Object.values(props), ...Object.values(handlers)])
      for (const { field, encoding } of wire) expect(encoding).toBe(schema[field]);
    for (const { events } of Object.values(handlers))
      for (const event of events) expect(EventID[event]).toBeGreaterThan(0);
  }
  const button = describeComponent("Button");
  expect(button.toolkit).toBe("swiftui");
  expect(describeComponent("WebView").toolkit).toBe("swiftui");
  expect(describeComponent("Sidebar").toolkit).toBe("appkit");
  expect(describeComponent("MetalView").toolkit).toBe("metal");
  expect(() => toolkitFor("constructor" as ComponentName)).toThrow("Unknown component");
  expect(button.props.variant.choices).toContain("glass");
  expect(button.props.width).toMatchObject({ type: "number", shared: true, required: false });
  expect(button.handlers.onPress).toMatchObject({ type: "() => void", events: ["press"], required: true });
  expect(describeComponent("Toggle").props.value.wire).toEqual([{ field: "checked", encoding: "bool" }]);
  expect(describeComponent("MetalView").props.texture.wire.map(x => x.field)).toEqual(["texWidth", "texHeight", "pixels"]);
  expect(describeComponent("TextField").handlers.onChange.events).toEqual(["text"]);
});

test("a catalog prop added without a matching wire field identifies the component and prop", () => {
  const text = components.Text;
  try {
    Object.assign(components, { Text: { ...text, letterSpacing: { type: "number", required: false } } });
    expect(() => describeComponent("Text")).toThrow("Missing wire description for Text.letterSpacing");
  } finally {
    Object.assign(components, { Text: text });
  }
});

test("the CLI returns readable text, machine data and a nonzero status for unknown views", async () => {
  const cli = async (...args: string[]) => {
    const proc = Bun.spawn([process.execPath, resolve(import.meta.dir, "../../../tools/describe.ts"), ...args],
      { stdout: "pipe", stderr: "pipe" });
    return Promise.all([proc.exited, new Response(proc.stdout).text(), new Response(proc.stderr).text()]);
  };
  const [code, text] = await cli("Button");
  expect(code).toBe(0);
  for (const term of ["<Button", "onPress", "variant", "Handlers", "opacity"]) expect(text).toContain(term);
  expect(text).toContain("@foreign-views/swiftui/react");
  expect(text).toContain("@foreign-views/swiftui/solid");
  expect(JSON.parse((await cli("button", "--json"))[1])).toEqual(describeComponent("Button"));
  expect(JSON.parse((await cli("--all", "--json"))[1])).toHaveLength(componentNames.length);
  expect((await cli("constructor"))[0]).toBe(1);
});

test("development checks catch unsupported props before mounting and suggest a compatible handler", () => {
  const tree = new HostTree(() => { throw Error("unexpected packet"); }, error => { throw error; });
  expect(() => new Instance(tree, "button", { onClick() {} })).toThrow("Did you mean onPress?");
  expect(() => new Instance(tree, "button", { variant: "context" })).toThrow("Button.variant");
  expect(() => new Instance(tree, "button", { onPress: 1 })).toThrow("expects a handler");
  expect(() => new Instance(tree, "button", { shader: "hello" })).toThrow("Button has no prop shader");
  expect(() => new Instance(tree, "text", { opacty: 1 })).toThrow("Did you mean opacity?");
  const node = new Instance(tree, "button", { label: "Save", onPress() {} });
  expect(() => node.update({ onClick: true })).toThrow("onPress");
  expect(node.props.label).toBe("Save");
});

test("every JSX example mounts in React and compiled Solid, and Save calls its handler", async () => {
  const build = resolve(import.meta.dir, "../../../.build");
  await mkdir(build, { recursive: true });
  const dir = await mkdtemp(resolve(build, "catalog-"));
  try {
    for (const renderer of ["react", "solid"]) {
      const path = resolve(dir, renderer + ".tsx");
      const snippets = componentNames.map(name => describeComponent(name).example).join("\n");
      await Bun.write(path, [
        ...Object.entries(Object.groupBy(componentNames, toolkitFor)).map(([toolkit, names]) =>
          `import { ${names.join(", ")} } from "@foreign-views/${toolkit}/${renderer}";`),
        'export const log: string[] = []; const console = { log: (line: string) => log.push(line) };',
        "export default function Examples() { return <VStack>", snippets, "</VStack>; }",
      ].join("\n"));
      const mod = renderer === "react" ? await import(path) : (await compileSolid(path)).app;
      const app = renderer === "react" ? mountReact(mod.default()) : mountSolid(mod.default);
      try {
        for (const name of componentNames) expect(app.nodes(describeComponent(name).kind).length).toBeGreaterThan(0);
        const save = app.nodes("button").find(n => n.sent.label === "Save")!;
        app.send(save, "press");
        expect(mod.log).toEqual(["Saved"]);
        expect(app.errors).toEqual([]);
      } finally { app.unmount(); }
    }
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("the production encoder omits the catalog and development diagnostics", async () => {
  const built = await Bun.build({ target: "bun", entrypoints: [resolve(import.meta.dir, "../src/tree.ts")],
    define: { "process.env.NODE_ENV": '"production"' }, minify: true });
  expect(built.success).toBeTrue();
  const code = await built.outputs[0].text();
  expect(code).not.toContain("Did you mean");
  expect(code).not.toContain("Run bun run describe");
  expect(code).not.toContain("One float4 per point");
});
