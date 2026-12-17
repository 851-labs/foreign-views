import { expect, test } from "bun:test";
import { generateSwift, generateTypeScript, parseModule } from "@foreign-views/core/generator";
import fixture from "./fixtures/controls/module.json";

const slider = fixture.views[0];
const parse = (spec: object) => parseModule({module:"Meter",views:[spec]});

test("an AppKit slider validates the mapped tick count before assigning it", () => {
  const ticks = { property: "numberOfTickMarks", value: "ticks" };
  const control = { ...slider.control, properties: [...slider.control.properties, ticks] };
  expect(() => parse({ ...slider, control })).toThrow("Expected a required scalar prop for numberOfTickMarks");
  const swift = generateSwift(parse({ ...slider, control, props: { ...slider.props, ticks: "integer" } }));
  expect(swift).toContain("guard (0...4096).contains(self.`ticks`) else { throw NativeModuleError.invalidValue }");
  expect(swift).toMatch(/let (v\d+) = options\.`ticks`\s+if control\.`numberOfTickMarks` != \1 \{ control\.`numberOfTickMarks` = \1 \}/);
});

test("AppKit properties keep assignment order, mappings and edits on the native side", () => {
  const module = parseModule(fixture);
  expect(module.sources).toEqual([]);
  const swift = generateSwift(module);
  const ts = generateTypeScript([module]);
  expect(swift).toContain("AppKit.NSSlider(frame: .zero)");
  expect(swift).toContain('context.setBoundValue("level", control.`doubleValue`)');
  expect(swift).toContain('context.boundValue("level", fallback: options.`level`)');
  expect(swift).toContain('self.`minValue` <= self.`maxValue`');
  expect(swift.indexOf("control.`maxValue`")).toBeLessThan(swift.indexOf("control.`doubleValue`"));
  expect(swift).toContain('context.emit("onPress")');
  expect(swift).toContain("control.`state` == .on");
  expect(swift).toContain("control.action = nil");
  expect(swift).toContain("#available(macOS 99.0, *)");
  expect(ts).toContain("class GainView");
  expect(ts).toContain('"level": "onChange"');
  expect(ts).not.toContain("NSSlider");
  expect(ts).not.toContain('"control":');
  const changed = {...slider,control:{...slider.control,type:"NSStepper"}};
  expect(parse(changed).views[0].contract).not.toBe(module.views[0].contract);
  const order = {...slider,control:{...slider.control,properties:[
    "isContinuous","minValue","maxValue",{property:"doubleValue",value:"level"},
  ]}};
  expect(parse(order).views[0].contract).not.toBe(module.views[0].contract);
});

test("AppKit declarations reject expressions, aliases, host-owned fields and ambiguous actions", () => {
  for (const extra of [{kind:"swiftui"}, {kind:"controller"}, {children:true}, {binary:true},
    {props:{...slider.props,level:"number?"}}, {bindings:undefined}, {events:{...slider.events,onPress:"void"}},
    {initializer:{type:"Button",arguments:[]}}, {records:{Foo:{value:"string"}}},
    {commands:{move:"integer"}}, {bindings:{level:"onChange",minValue:"onMin"},events:{onChange:"number",onMin:"number"}}])
    expect(() => parse({...slider,...extra})).toThrow();
  const patch = (extra: object) => () => parse({...slider,control:{...slider.control,...extra}});
  for (const type of ["NSSlider()","Other","NSView.foo","NSObject; exit(0)"]) expect(patch({type})).toThrow();
  for (const name of ["doubleValue()","isEnabled","action","target","alphaValue","__proto__","doubleValue\n", "state"])
    expect(patch({properties:["minValue","maxValue","isContinuous",{property:name,value:"level"}]})).toThrow();
  for (const extra of [{action:"onChange"}, {action:"unrelated"}, {method:"bad"}, {properties:null},
    {minimumMacOS:"27.1)"}, {properties:["maxValue","maxValue"]}, {properties:["minValue"]},
    {properties:["minValue", {property:"doubleValue",value:"level"}, "maxValue","isContinuous"]},
    {properties:[{property:"doubleValue",value:"minValue"},{property:"stringValue",value:"level"},"maxValue","isContinuous"]}])
    expect(patch(extra)).toThrow();
});
