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
