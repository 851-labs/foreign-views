import { expect, test } from "bun:test";
import { controls, declaration } from "../cli/appkit/properties";
import { draft, emitCommand, snippet } from "../cli/appkit/selection";
import { catalog } from "../cli/sdk/catalog";
import type { Graph, Symbol } from "../cli/sdk/symbols";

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

test("offline selections reproduce the CLI order and guard incompatible assignments before copying", () => {
  const [channel,meter] = controls(graph());
  const level = {props:["minValue","maxValue","doubleValue"], bind:"doubleValue"};
  expect(emitCommand(meter,level)).toBe("bun run appkit NSMeter --props minValue,maxValue --bind doubleValue --emit");
  expect(emitCommand(meter,{props:["doubleValue","hint"],bind:"doubleValue"}))
    .toBe("bun run appkit NSMeter --props doubleValue,hint --bind doubleValue --emit");
  expect(emitCommand(meter,{press:true})).toBe("bun run appkit NSMeter --press --emit");
  expect(draft(meter, level)).toEqual(declaration(meter,{props:["minValue","maxValue"],bind:"doubleValue"}));
  expect(()=>draft(meter,{props:["doubleValue","minValue"]})).toThrow("range");
  expect(()=>emitCommand(channel,{bind:"color",props:["state"]})).toThrow("one control value");
  expect(snippet(channel,{bind:"color"},"ts")).toContain("color: number");
  expect(snippet(meter,{press:true},"react")).toContain("onPress(): void");
  expect(snippet(channel,{bind:"state"},"solid")).toContain("state={value()}");
});

test("both SDK browsers bundle locally and keep arbitrary SDK text out of markup", async () => {
  for (const framework of ["AppKit","SwiftUI"] as const) {
    const payload = {name:"</script><script>alert('SDK')</script>",label:"__SCRIPT__"};
    const html = await catalog(framework,payload);
    expect(html).not.toContain(payload.name);
    expect(html).not.toMatch(/<script[^>]*\bsrc\s*=/i);
    expect(html).toContain("default-src 'none'");
    const raw = html.match(/<script[^>]*id="data"[^>]*>(.*?)<\/script>/s)?.[1];
    expect(JSON.parse(raw!)).toEqual(payload);
    expect(html).toContain(framework);
  }
});
