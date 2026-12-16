import { expect, test } from "bun:test";
import { generateSwift, generateTypeScript, parseModule } from "@foreign-views/core/generator";
import controls from "./fixtures/initializers/module.json";

const base = {
  kind:"swiftui", type:"Preference", name:"test.preference@1",
  props:{checked:"boolean"}, events:{onToggle:"boolean"}, bindings:{checked:"onToggle"},
  slots:["name"],
};
const args = [{ label:"isOn", binding:"checked" }, { label:"label", slot:"name" }];
const toggle = { type:"Toggle", arguments:args };
const parse = (initializer: unknown = toggle, override: object = {}) =>
  parseModule({module:"Preferences", views:[{ ...base, initializer, ...override }]});

test("a source-free target emits ordinary SwiftUI expressions and the same TypeScript view API", () => {
  const m = parseModule(controls);
  expect(m.sources).toEqual([]);
  const progress = parseModule({module:"Loading", views:[{
    name:"test.spinner@1", type:"Spinner", kind:"swiftui", initializer:{type:"ProgressView",arguments:[]},
  }]});
  expect(generateSwift(progress)).toContain("SwiftUI.ProgressView()");
  const swift = generateSwift(m);
  expect(swift).toContain("SwiftUI.Toggle(isOn: bindings.`enabled`, label: { slots.`caption` })");
  expect(swift).toContain("SwiftUI.Button(action: { events.onReset() }, label: { slots.`caption` })");
  expect(swift).toContain("SwiftUI.Text(options.`text`)");
  expect(swift).toContain("SwiftUI.ProgressView()");
  expect(swift).toContain("@available(macOS 99.0, *)");
  expect(swift).toContain('if #available(macOS 99.0, *) {\n            try registry.registerSwiftUI("system.future@1"');
  const ts = generateTypeScript([m]);
  expect(ts).toContain("NotificationsView extends SlottedView");
  expect(ts).not.toContain("initializer");
  expect(ts).not.toContain("SwiftUI");
  for (const view of m.views) {
    expect(ts).toContain(view.contract);
    expect(swift).toContain(view.contract);
  }
});

test("initializer identity includes overload, argument order and availability", () => {
  const hash = (fields:object) => parse({ ...toggle, ...fields }).views[0].contract;
  expect(hash({})).toBe(hash({arguments:[{binding:"checked",label:"isOn"}, args[1]]}));
  for (const patch of [
    {type:"DisclosureGroup"}, {minimumMacOS:"26.1"}, {arguments:args.toReversed()},
    {arguments:[{...args[0],label:"isEnabled"}, args[1]]},
  ]) expect(hash(patch)).not.toBe(hash({}));
  expect(parseModule({ ...controls,sources:[] })).toEqual(parseModule(controls));
  expect(() => parse(toggle,{kind:"appkit",slots:undefined,bindings:undefined})).toThrow("SwiftUI");
  expect(() => parseModule({module:"Mixed", views:[...controls.views,base]})).toThrow("source");
});

test("the generator checks each field once and accepts identifiers only", () => {
  for (const arg of [
    {}, {label:"isOn"}, {label:"isOn",binding:"wrong"}, {label:"isOn",binding:"checked",value:"checked"},
    {label:"isOn",value:"checked"}, {label:"isOn",action:"onToggle"}, {label:"isOn",binding:["checked"]},
    {label:"isOn",binding:"checked",code:"raw"}, {label:"\n",binding:"checked"},
    {label:"isOn: true); print(1)",binding:"checked"}, {label:"1",binding:"checked"}, {label:0,binding:"checked"},
  ]) expect(() => parse({...toggle,arguments:[arg,args[1]]})).toThrow();
  for (const patch of [
    {arguments:[args[0]]}, {arguments:[...args,args[0]]}, {arguments:Array(65).fill(args[0])}, {arguments:"isOn"},
    {type:"SwiftUI.Toggle"}, {type:"Toggle()"}, {type:"_View"}, {type:"Bad\n"}, {source:"foo"},
    {minimumMacOS:"25.1"}, {minimumMacOS:"27.1, *)"}, {minimumMacOS:27}, {minimumMacOS:"27.00"},
  ]) expect(() => parse({...toggle,...patch})).toThrow();
  for (const extra of [
    {props:{...base.props,value:"string[]"}}, {slots:undefined,children:true}, {records:{User:{name:"string"}}},
    {events:{...base.events, onPress:"boolean"}}, {props:{...base.props,value:"integer?"}},
  ]) expect(() => parse(toggle,extra)).toThrow();
});
