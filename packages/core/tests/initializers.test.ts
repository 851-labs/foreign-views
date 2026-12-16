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

test("SwiftUI preserves modifier order and includes style, order and constants in the contract", () => {
  const style = {name:"toggleStyle",arguments:[{label:"_",member:"switch"}]};
  const before = {name:"padding",arguments:[{label:"_",literal:6}]};
  const after = {name:"padding",arguments:[{label:"_",literal:8}]};
  const background = {name:"background",arguments:[{label:"_",member:"blue"}]};
  const digit = {name:"monospacedDigit",arguments:[]};
  const render = (modifiers:unknown[]) => parse({...toggle,modifiers});
  const result = render([style,before,background,after,digit]);
  const swift = generateSwift(result);
  expect(swift).toContain([
    "SwiftUI.Toggle(isOn: bindings.`checked`, label: { slots.`name` })",
    ".toggleStyle(.switch)", ".padding(6)", ".background(.blue)", ".padding(8)", ".monospacedDigit()",
  ].join("\n            "));
  expect(generateTypeScript([result])).not.toContain("toggleStyle");
  const hash = (...ms:unknown[]) => render(ms).views[0].contract;
  expect(hash()).toBe(parse().views[0].contract);
  expect(hash(style)).toBe(hash({arguments:[{member:"switch",label:"_"}],name:"toggleStyle"}));
  expect(hash(style)).not.toBe(hash());
  expect(hash(before,background,after)).not.toBe(hash(after,background,before));
  expect(hash(before)).not.toBe(hash(after));
  expect(hash(style)).not.toBe(hash({name:"toggleStyle",arguments:[{label:"_",member:"button"}]}));
});

test("modifier-only inputs install binding, event and slot context and preserve string data", () => {
  const field = {name:"help",arguments:[{label:"_",value:"hint"}]};
  const m = parse({type:"Text",arguments:[{label:"_",value:"title"}],modifiers:[
    field,
    {name:"accessibilityLabel",arguments:[{label:"_",value:"title"}]},
    {name:"disabled",arguments:[{label:"_",literal:false}]},
    {name:"onAppear",arguments:[{label:"perform",action:"onLoad"}]},
    {name:"popover",arguments:[{label:"isPresented",binding:"checked"},{label:"content",slot:"name"}]},
    {name:"accessibilityHint",arguments:[{label:"_",literal:'🌊\n"\\(never())\u0000'}]},
  ]}, {props:{...base.props,title:"string",hint:"string"},events:{...base.events,onLoad:"void"}});
  const swift = generateSwift(m);
  for (const text of [
    "let bindings = PreferenceBindings", "let events = PreferenceEvents", "let slots = PreferenceSlots",
    ".help(options.`hint`)", ".accessibilityLabel(options.`title`)", ".disabled(false)",
    ".onAppear(perform: { events.onLoad() })",
    ".popover(isPresented: bindings.`checked`, content: { slots.`name` })",
    '.accessibilityHint("🌊\\u{a}\\u{22}\\u{5c}(never())\\u{0}")',
  ]) expect(swift).toContain(text);
});

test("styles only admit bounded, structured arguments and each declared field has a single source", () => {
  const mod = {name:"help", arguments:[{label:"_",literal:"Info"}]};
  const invalid = (modifiers: unknown) => expect(() => parse({...toggle,modifiers})).toThrow();
  for (const chain of [null,"",{},Array(17).fill(mod),[0],[{name:"padding"}],
    [{...mod,extra:1}], [{...mod,arguments:Array(9).fill(mod.arguments[0])}]]) invalid(chain);
  for (const name of ["a()", ".blue", "blue.red", "bad\n", "name) }", "super", "self", "a".repeat(65), 2]) {
    invalid([{...mod,name}]);
    invalid([{...mod,arguments:[{label:"_",member:name}]}]);
  }
  for (const literal of [undefined, null, {}, [], NaN, Infinity, 2**54, "\udc00", "a".repeat(1025)])
    invalid([{...mod,arguments:[{label:"_",literal}]}]);
  for (const arg of [{slot:"name"},{binding:"checked"},{value:"checked"},{literal:1,member:"blue"},{raw:"x"},{value:"other"}])
    invalid([{...mod,arguments:[{label:"_",...arg}]}]);
  expect(() => parse({...toggle,arguments:[...args,{label:"_",member:"small"}]})).toThrow();
});
