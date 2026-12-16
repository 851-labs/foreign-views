import { expect, test } from "bun:test";
import { defineNativeView, ModuleView, type NativeProps, type NativeRecord } from "@foreign-views/core";
import { dispatchModule, encodeCommand, encodeModule } from "../src/modules";
import { generateSwift, generateTypeScript, parseModule } from "@foreign-views/core/generator";

const spec = defineNativeView({
  name: "test.route@1",
  records: {
    Point: { id: "integer", x: "number", y: "number", label: "string?" },
    Path: { start: "Point", waypoints: "Point[]", tags: "string[]?" },
  },
  props: { route: "Path", cursor: "Point?" },
  events: { onSelect: "Point[]", onChange: "Path" },
  commands: { move: "Point", compare: "Path[]" },
});

const place: NativeRecord<typeof spec, "Point"> = { x: 1.5, y: 2, id: 99, label: "🏔" };
const route = { start: place, waypoints: [{ id: 1, x: -0.25, y: 89.9 }] };
const manifest = (patch: object) => parseModule({ module: "Navigation", sources: ["Route.swift"],
  views: [{ kind: "appkit", type: "Route", ...spec, ...patch }] });

// These unreachable examples are still checked by tsc.
function checkInference() {
  const view = new ModuleView(spec, {
    route, onSelect(points) { points[0].label?.toUpperCase(); },
    onChange(value) { value.waypoints[0].x.toFixed(2); },
  });
  view.command("compare", [route]);
  view.command("move", place);
  // @ts-expect-error a missing y coordinate cannot be passed to Swift
  view.command("move", { x: 1, id: 2 });
  // @ts-expect-error the inner tag is a string
  view.set({ route: { ...route, tags: [42] } });
  // @ts-expect-error selection is an array
  const bad: NativeProps<typeof spec> = { route, onSelect: (p: typeof place) => {} };
}

test("records have stable names and declaration order across both generators", () => {
  const a = manifest({});
  const b = manifest({ records: { Path: spec.records.Path, Point: { y: "number", x: "number", label: "string?", id: "integer" } } });
  expect(generateSwift(a)).toBe(generateSwift(b));
  expect(generateTypeScript([a])).toBe(generateTypeScript([b]));
  const swift = generateSwift(a);
  expect(swift).toContain("struct RoutePoint: Codable, Sendable, Equatable, NativeFieldValue");
  expect(swift).toContain("let `waypoints`: [RoutePoint]");
  expect(swift).toContain("var `tags`: [String]?");
  expect(swift).toContain("func onSelect(_ value: [RoutePoint])");
  expect(swift).toContain("try call.value([RoutePath].self)");
  expect(generateTypeScript([a])).toContain('export type RoutePath = NativeRecord<typeof Route, "Path">');
  const changed = manifest({ records: { ...spec.records, Point: { ...spec.records.Point, z: "number?" } } });
  expect(changed.views[0].contract).not.toBe(a.views[0].contract);
  const shadow = parseModule({ module: "Other", sources: ["Other.swift"],
    views: [{ type: "RoutePoint", name: "other.view@1", props: {}, events: {}, kind: "swiftui" }] });
  expect(() => generateTypeScript([a,shadow])).toThrow("Duplicate");
});

test("declarations reject misspelled types, recursive records, Swift collisions and unbounded depth", () => {
  const invalid = [
    null, 42, [], {}, { Point: {} }, { Point: { "a)": "integer" } }, { Point: { x: "missing" } },
    { Point: { x: "void" } }, { Point: { x: "Point[]?" } },
    { Point: { a: "Path?" }, Path: { b: "Point[]" } },
    { View: { x: "number" } }, { Point: { toJSON: "string" } },
    { Point: { x: "number[][]" } }, { Point: { x: "string?[]" } },
    Object.fromEntries(Array.from({length: 9}, (_, i) => ["R" + i, { next: i < 8 ? "R" + (i+1) : "string" }])),
  ];
  for (const records of invalid)
    expect(() => manifest({ records, props: {}, events: {}, commands: undefined })).toThrow();
  expect(() => manifest({ props: { route: "Unknown" } })).toThrow("property");
  expect(() => manifest({ events: { onMove: "Point?" } })).toThrow("event");
  expect(() => manifest({ bindings: { route: "onChange" }, commands: undefined, kind: "swiftui" })).toThrow("required");
  expect(Object.isFrozen(spec.records.Point)).toBe(true);
});

test("options, commands and events enforce the same record and array shapes", () => {
  const encode = (start: unknown) => encodeModule({ definition: spec, route: { ...route, start } }).nativeConfig as string;
  expect(JSON.parse(encode(place))).toEqual({ route });
  expect(encode(place)).toBe(encode({ id: 99, label: "🏔", x: 1.5, y: 2 }));
  expect(JSON.parse(encodeCommand(spec, "compare", [[route]]))).toEqual({name:"compare",value:[route]});
  let selections = 0;
  const receive = (value: unknown) => dispatchModule({definition: spec, onSelect(points: typeof place[]) {
    expect(points[0]).toEqual(place);
    selections++;
  }}, JSON.stringify({ name: "onSelect", value }));
  for (const point of [null, 1, [], {}, { ...place, x: Infinity }, { ...place, id: 2.5 },
    { ...place, id: Number.MAX_SAFE_INTEGER+1 }, { ...place, label: null }, { ...place, x: false },
    { ...place, label: "\ud800" }, { ...place, extra: true }]) {
    expect(() => encode(point)).toThrow("route.start");
    expect(() => encodeCommand(spec, "move", [point])).toThrow("move");
    expect(() => receive([point])).toThrow("onSelect[0]");
  }
  expect(selections).toBe(0);
  receive([place]);
  expect(selections).toBe(1);
  for (const waypoints of [new Array(1), [undefined], Array(4097).fill(place)])
    expect(() => encodeModule({ definition: spec, route: { ...route, waypoints } })).toThrow("waypoints");
  expect(() => encodeCommand(spec, "move", [{ ...place, label: "⚡".repeat(30_000) }])).toThrow("64 KiB");
  expect(() => encodeModule({ definition: spec, route: { ...route, tags: Array(70).fill("x".repeat(65536)) } }))
    .toThrow("4 MiB");
  expect(() => encodeCommand(spec, "compare", [Array(16).fill({ ...route, waypoints: Array(1024).fill(place) })]))
    .toThrow("65,536");
});
