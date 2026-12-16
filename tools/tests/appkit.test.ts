import { expect, test } from "bun:test";
import { controls, declaration } from "../appkit/properties";
import type { Graph, Symbol } from "../sdk/symbols";

function graph() {
  function cls(name:string): Symbol {
    return {identifier:{precise:name},kind:{identifier:"swift.class"},pathComponents:[name],accessLevel:"open"};
  }
  function prop(owner:string, key:string, type:string, writable=true): Symbol {
    return {identifier:{precise:owner+"."+key},kind:{identifier:"swift.property"},pathComponents:[owner,key],
      accessLevel:"open", declarationFragments:[
        {kind:"text",spelling:"var " + key + ": " + type + " { get "},
        {kind:"keyword",spelling:writable ? "set" : "get"},
        {kind:"text",spelling:" }"},
      ]};
  }
  const inherit = (source:string,target:string) => ({kind:"inheritsFrom",source,target});
  const fixture: Graph = {
    symbols:[
      cls("NSControl"),cls("NSMeter"),cls("NSChannel"),cls("NSWindow"),cls("NSLoop"),
      prop("NSControl","doubleValue","Double"), prop("NSControl","isEnabled","Bool"),
      prop("NSMeter","minValue","Double"),prop("NSMeter","maxValue","Swift.Double"),
      prop("NSMeter","color","NSColor?"),prop("NSChannel","doubleValue","Double",false),
      prop("NSChannel","state","NSControl.StateValue"),
      prop("NSChannel","color","NSColor"),prop("NSChannel","dateValue","Date"),
      {...prop("NSMeter","obsolete","Int"),availability:[{domain:"macOS",deprecated:{major:13}}]},
      {...prop("NSMeter","hint","String"),availability:[{domain:"macOS",introduced:{major:27,minor:1}}]},
      {...prop("NSMeter","privateValue","Bool"),accessLevel:"internal"},
    ],
    relationships:[inherit("NSMeter","NSControl"),inherit("NSChannel","NSMeter"),inherit("NSLoop","NSLoop")],
  };
  return fixture;
}

test("AppKit fields follow public scalar setters through inheritance and honor a read-only override", () => {
  const [channel,meter] = controls(graph());
  expect(controls(graph()).map(c => c.name)).toEqual(["NSChannel","NSMeter"]);
  expect(meter.fields.map(f => f.name)).toEqual(["doubleValue","hint","maxValue","minValue"]);
  expect(meter.fields[0]).toEqual({name:"doubleValue",owner:"NSControl",type:"number"});
  expect(meter.skipped.obsolete).toContain("Deprecated");
  expect(meter.skipped.color).toContain("Swift adapter");
  expect(meter.skipped.isEnabled).toContain("Host-managed");
  expect(channel.skipped.doubleValue).toContain("No public setter");
  expect(channel.fields.at(-1)?.type).toBe("boolean");
});

test("selection preserves order, adopts the newest property availability and reuses one typed binding", () => {
  const [channel,meter] = controls(graph());
  const view = declaration(meter,{props:["minValue","maxValue","hint"],bind:"doubleValue"}).views[0];
  expect(view.control.properties).toEqual(["minValue","maxValue","hint","doubleValue"]);
  expect(view.control.minimumMacOS).toBe("27.1");
  expect(view.bindings).toEqual({doubleValue:"onChange"});
  expect(view.events).toEqual({onChange:"number"});
  for (const [bind,adapter] of [["color","AppKitColorRGBA8"],["dateValue","UnixMilliseconds"]]) {
    const custom = declaration(channel,{bind}).views[0];
    expect(custom.adapters).toEqual({[bind]:adapter});
    expect(custom.props).toEqual({[bind]:"integer"});
    expect(custom.events).toEqual({onChange:"integer"});
    expect(()=>declaration(channel,{bind,props:["state"]})).toThrow("Choose one control value");
  }
  expect(declaration(channel,{bind:"state"}).views[0].events).toEqual({onChange:"boolean"});
  expect(declaration(meter,{press:true}).views[0].events).toEqual({onPress:"void"});
  for (const selection of [{},{props:["minValue","minValue"]},{props:["doubleValue","minValue"]},
    {bind:"doubleValue",press:true},{bind:"isEnabled"},{bind:"__proto__"},{props:["color"]}])
    expect(()=>declaration(meter,selection)).toThrow();
});
