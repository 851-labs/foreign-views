import { expect, test } from "bun:test";
import { generateSwift, generateTypeScript, parseModule } from "@foreign-views/core/generator";
import fixture from "./fixtures/adapters/module.json";

const [fader, mix, legend] = fixture.views;
const parse = (view:object) => parseModule({...fixture,views:[view]});

test("value adapters keep the wire type, validate before commit and bind on the main actor", () => {
  const module = parseModule(fixture);
  const swift = generateSwift(module);
  const ts = generateTypeScript([module]);
  expect(swift).toContain("try NativeValues.validate(Percent.self, self.`gain`)");
  expect(swift).toContain('NativeValues.value(Percent.self, context.boundValue("gain", fallback: options.`gain`))');
  expect(swift).toContain('NativeValues.edit(Percent.self, control.`doubleValue`, in: context, field: "gain")');
  expect(swift).toContain("SwiftUI.Slider(value: NativeValues.binding(Percent.self, bindings.`gain`))");
  expect(swift).toContain(".opacity(NativeValues.value(Percent.self, options.`level`))");
  expect(ts).toContain('"gain": "integer"');
  expect(ts).toContain('"gain": "onChange"');
  expect(ts).not.toContain("Percent");
  for (const view of fixture.views) {
    const stamp = parse(view).views[0].contract;
    expect(parse({...view,adapters:undefined}).views[0].contract).not.toBe(stamp);
    expect(ts).toContain(stamp);
  }
  expect(parse({...mix,adapters:{gain:"Intensity"}}).views[0].contract).not.toBe(parse(mix).views[0].contract);
});

test("only required scalar fields on generated views can name a Swift adapter", () => {
  for (const adapters of [null,"", {},[],{gain:""}, {gain:"Swift.Bad"}, {gain:"Number()"}, {gain:"Bad\n"},
    {gain:"Foo();"}, {gain:"NativeValues"}, {gain:123}, {maxValue:"Percent"}, {unknown:"Percent"}])
    expect(() => parse({...fader,adapters})).toThrow();
  expect(() => parse({...legend,props:{...legend.props,level:"integer?"}})).toThrow("scalar");
  expect(() => parse({...mix,initializer:undefined})).toThrow("generated");
  expect(() => parse({...fader,control:undefined,bindings:undefined})).toThrow("generated");
});
