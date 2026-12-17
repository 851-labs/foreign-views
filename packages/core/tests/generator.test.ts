import { expect, test } from "bun:test";
import { generateSwift, generateTypeScript, parseModule } from "@foreign-views/core/generator";

const view = { name: "studio.map@1", kind: "swiftui", type: "MapPanel", children: true,
  props: { zoom: "number", title: "string?" }, events: { onPlace: "string", onClear: "void" } };
const input = { module: "Places", sources: ["MapPanel.swift"], views: [view] };

test("interfaces and code generation are deterministic and track both props and events", () => {
  const mod = parseModule(input);
  const alternate = parseModule({ ...input, views: [{ ...view, props: { title: "string?", zoom: "number" } }] });
  expect(generateTypeScript([alternate])).toBe(generateTypeScript([mod]));
  expect(generateSwift(alternate)).toBe(generateSwift(mod));
  expect(generateSwift(mod)).toContain("onPlace(_ value: String)");
  expect(generateSwift(mod)).toContain("onClear()");
  expect(generateSwift(mod)).toContain("children: children");
  expect(generateTypeScript([mod])).toContain(mod.views[0].contract);
  expect(generateSwift(mod)).toContain(mod.views[0].contract);
  for (const change of [{ props: { zoom: "integer" } }, { events: { onPlace: "number" } }, { children: false }]) {
    const changed = parseModule({ ...input, views: [{ ...view, ...change }] });
    expect(changed.views[0].contract).not.toBe(mod.views[0].contract);
  }
});

test("the generator rejects unsafe source paths, conflicting names and unsupported types", () => {
  for (const services of [[], { name: "catalog" }])
    expect(() => parseModule({ ...input, services })).toThrow("Expected a list of services in Places");
  expect(() => parseModule({ ...input, views: [{ ...view, kind: "view" }] }))
    .toThrow("Expected appkit, controller or swiftui for MapPanel");
  for (const sources of [["../outside.swift"], ["one.swift", "ONE.swift"], ["Bindings.swift"], [], ["Test\n.swift"]])
    expect(() => parseModule({ ...input, sources })).toThrow();
  for (const module of ["A); import Foo", "SwiftUI", "ForeignViewsModules", "Build\n"])
    expect(() => parseModule({ ...input, module })).toThrow();
  for (const patch of [{ type: "A.B" }, { name: "appkit.label@1" }, { props: { text: "image" } },
    { events: { callback: "string" } }, { props: { title: ["number"] } }, { binary: true },
    { children: 42 }, { arbitrary: "execute" }, { props: { constructor: "integer" } }])
    expect(() => parseModule({ ...input, views: [{ ...view, ...patch }] })).toThrow();
  const mod = parseModule(input);
  expect(() => generateTypeScript([mod,mod])).toThrow("Duplicate");
  expect(() => generateTypeScript([mod,{ ...mod, module:"Other" }])).toThrow("Duplicate");
  const collision = parseModule({ ...input, views: [view,{ ...view, type:"MapPanelView", name: "other@1" }] });
  expect(() => generateSwift(collision)).toThrow("Duplicate");
});

test("named SwiftUI slots generate ordered interfaces with a distinct contract", () => {
  const { children, ...base } = view;
  const parse = (slots: unknown, patch: object = {}) => parseModule({ ...input, views: [{ ...base, slots, ...patch }] });
  const entry = parse(["heading", "actions"]);
  expect(entry.views[0].children).toBe(true);
  expect(entry.views[0].contract).not.toBe(parseModule(input).views[0].contract);
  expect(entry.views[0].contract).not.toBe(parse(["actions", "heading"]).views[0].contract);
  expect(entry.views[0].contract).not.toBe(parse(["heading", "footer"]).views[0].contract);
  expect(generateTypeScript([entry])).toContain("MapPanelSlots = NativeSlots<typeof MapPanel, View>");
  expect(generateTypeScript([entry])).toContain("MapPanelView extends SlottedView<typeof MapPanel>");
  const swift = generateSwift(entry);
  expect(swift).toContain("MapPanelSlots(children)");
  expect(swift).toContain("self.`actions` = children.content(at: 1)");
  expect(swift).toContain('static let slotNames = ["heading","actions"]');
  for (const bad of [[], ["same","same"], ["A"], ["a b"], ["self"], ["children"], ["a\n"], null, 1, true,
    [false], ["nested.slot"], ["a); import AppKit"], Array.from({ length: 65 }, (_, i) => "slot" + i)])
    expect(() => parse(bad)).toThrow();
  for (const patch of [{ kind: "appkit" }, { children: false }, { children: true }, { name: "foreign.slot@1" }])
    expect(() => parse(["heading"], patch)).toThrow();
});

test("commands generate an exhaustive Swift enum and participate in the interface fingerprint", () => {
  const parse = (commands: unknown, kind = "appkit") =>
    parseModule({ ...input, views: [{ ...view, children: false, kind, commands }] });
  const mod = parse({ flyTo: "string", reset: "void" });
  const text = generateSwift(mod);
  expect(text).toContain("enum MapPanelCommand: Decodable, Sendable");
  expect(text).toContain("case `flyTo`(String)");
  expect(text).toContain("try call.noValue()");
  expect(text).toContain("extension MapPanel: ForeignViewsModules.NativeCommandComponent {}");
  expect(text).toContain("MapPanelCommand.Type = MapPanel.Command.self");
  expect(generateSwift(parse(undefined))).not.toContain("NativeCommandComponent");
  expect(generateTypeScript([mod])).toContain('"commands"');
  expect(mod.views[0].contract).not.toBe(parse({ flyTo: "integer", reset: "void" }).views[0].contract);
  expect(mod.views[0].contract).not.toBe(parse(undefined).views[0].contract);
  expect(() => parse({ flyTo: "integer" }, "swiftui")).toThrow("AppKit");
  for (const bad of [[], {}, null, { jump: "string?" }, { self: "number" }, { "a()": "void" },
    { constructor: "void" }, { data: "integer" }, { type: ["boolean"] }])
    expect(() => parse(bad)).toThrow();
});

test("an integer revision exposes the native event queue's version check", () => {
  const versioned = parseModule({ ...input, views: [{ ...view, props: { revision: "integer" } }] });
  const swift = generateSwift(versioned);
  expect(swift).toContain('onPlace(_ value: String, revision: Int = 0) { context.emit("onPlace", value, revision: revision) }');
  expect(swift).toContain('onClear(revision: Int = 0) { context.emit("onClear", Optional<Int>.none, revision: revision) }');
  expect(generateSwift(parseModule(input))).not.toContain("revision:");
});

test("SwiftUI bindings must match required scalar props one to one", () => {
  const base = { ...view, props: { zoom: "number", active: "boolean", label: "string?" },
    events: { onZoom: "number", onLevel: "number", onActive: "boolean", onLabel: "string" } };
  const parse = (bindings: unknown, extra = {}) => parseModule({ ...input, views: [{ ...base, bindings, ...extra }] });
  const mod = parse({ zoom: "onZoom", active: "onActive" });
  expect(generateTypeScript([mod])).toBe(generateTypeScript([parse({active:"onActive", zoom:"onZoom"})]));
  const swift = generateSwift(mod);
  expect(swift).toContain("struct MapPanelBindings");
  expect(swift).toContain("let `zoom`: Binding<Double>");
  expect(swift).toContain("let `active`: Binding<Bool>");
  expect(swift).toContain("func onLevel");
  expect(swift).not.toContain("func onZoom");
  expect(mod.views[0].contract).not.toBe(parse(undefined).views[0].contract);
  expect(mod.views[0].contract).not.toBe(parse({zoom:"onLevel", active:"onActive"}).views[0].contract);
  for (const bad of [null, {}, [], { zoom: false }, { zoom: "onActive" }, { zoom: "onMissing" },
    { missing: "onZoom" }, { label: "onLabel" }, { zoom: "onZoom", active: "onZoom" }])
    expect(() => parse(bad)).toThrow();
  for (const extra of [{ kind: "appkit" }, {props: {...base.props, revision:"integer"}},
    {props: {...base.props, editSequences:"number"}}])
    expect(() => parse({zoom:"onZoom"}, extra)).toThrow();
});

test("local libraries are explicit build inputs independent of the view interface", () => {
  const parse = (packages: unknown) => parseModule({ ...input, packages });
  const product = { path: "../../Color Kit", product: "Scheme" };
  const mod = parse([product]);
  expect(mod.packages).toEqual([product]);
  expect(generateTypeScript([mod])).toBe(generateTypeScript([parseModule(input)]));
  expect(generateSwift(mod)).toEqual(generateSwift(parseModule(input)));
  for (const bad of [null, [], "path", [product,product], [false], [null], [{ ...product, version: "2" }],
    [{ path: "../Lib" }], [{ ...product, product: "A\"); import Swift" }], [{ ...product, product: "ForeignViewsNative" }]])
    expect(() => parse(bad)).toThrow();
  for (const path of ["", " ", "/Library/test", "~/.local", "https://example.org/Foo", "file:///tmp", "a\nb", "a\\(b)"])
    expect(() => parse([{...product, path}])).toThrow();
});

test("controller components must own their view and can take typed commands", () => {
  const config = { ...view, kind:"controller", children:false, commands:{center:"void"} };
  const parse = (changes = {}) => parseModule({ ...input, views: [{ ...config, ...changes }] });
  const mod = parse(), swift = generateSwift(mod);
  expect(swift).toContain('registry.registerController("studio.map@1", MapPanel.self');
  expect(swift).toContain("MapPanelOptions.Type = MapPanel.Options.self");
  expect(swift).toContain("extension MapPanel: ForeignViewsModules.NativeCommandComponent {}");
  expect(swift).toContain("MapPanelCommand.Type = MapPanel.Command.self");
  expect(generateSwift(parse({commands: undefined}))).not.toContain("NativeCommandComponent");
  expect(mod.views[0].contract).not.toBe(parse({kind:"appkit"}).views[0].contract);
  expect(() => parse({ children: true })).toThrow("owns");
  expect(() => parse({ slots: ["heading"] })).toThrow();
  expect(() => parse({ bindings: { zoom: "onPlace" } })).toThrow();
});

test("service-only modules generate typed operations with no view requirement", () => {
  const service = { type:"IndexService", name:"studio.index@1", records:{ Query:{term:"string"} },
    methods:{ search:{input:"Query", output:"integer[]"}, refresh:{input:"void", output:"void"} } };
  const parse = (item = {}) => parseModule({ module:"Books", sources:["Index.swift"], services:[{...service,...item}] });
  const m = parse(), swift = generateSwift(m), ts = generateTypeScript([m]);
  expect(m.views).toHaveLength(0);
  expect(swift).toContain("registry.registerService");
  expect(swift).toContain("try call.value(IndexServiceQuery.self)");
  expect(swift).toContain("() async throws -> [Int]");
  expect(swift).toContain("try call.noValue()");
  expect(ts).toContain("defineNativeService");
  expect(ts).toContain("NativeRecord<typeof IndexService");
  expect(ts).toContain("requiredNative = [...requiredViews, ...requiredServices]");
  expect(ts).not.toContain("ModuleView");
  expect(generateTypeScript([parse({ methods:Object.fromEntries(Object.entries(service.methods).reverse()) })])).toBe(ts);
  const modified = parse({ methods:{ search:{input:"Query",output:"string"} } });
  expect(m.services![0].contract).not.toBe(modified.services![0].contract);
  for (const methods of [null, [], {}, { execute:{} }, { request:{input:"Any",output:"void"} },
    { request:{ input:"string?",output:"void" } }, { run:{input:"string",output:"void", extra:"number"} },
    ...["then", "name", "contract", "methods", "constructor", "run()", "bad.value", "A", ""].map(k =>
      ({ [k]:service.methods.search }))]) expect(() => parse({methods})).toThrow();
  for (const change of [{ name:"foreign.x@1" }, { name:"unversioned" }, { type:"NativeServiceOperation" },
    { kind:"appkit" }, { records:{ Query:{term:"Query"} } }]) expect(() => parse(change)).toThrow();
  const collision = parseModule({ ...input, services:[{...service,name:view.name}] });
  expect(() => generateSwift(collision)).toThrow("Duplicate");
  expect(() => generateSwift(parseModule({ ...input, services:[{...service,type:view.type}] }))).toThrow("Duplicate");
});
