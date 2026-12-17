import { expect, test } from "bun:test";
import { generateSwift, parseModule } from "@foreign-views/core/generator";
import type { Graph } from "../cli/sdk/symbols";
import { rejectedCalls } from "../cli/sdk/compiler";
import { candidates, manifest } from "../cli/swiftui/signatures";
import { combine } from "../cli/swiftui/compiler";
import { examples } from "../cli/swiftui/examples";

// Small synthetic graphs make no assumptions about which SDK is installed.
type Field = [string, string, string, boolean?];
function graph(fields: Field[], version = 26, name = "Sample"): Graph {
  const symbols: Graph["symbols"] = [
    { identifier:{precise:"view"}, kind:{identifier:"swift.protocol"}, pathComponents:["View"] },
    { identifier:{precise:"widget"}, kind:{identifier:"swift.struct"}, pathComponents:[name] },
    {
      identifier:{precise:"constructor"}, kind:{identifier:"swift.init"}, pathComponents:[name,"init"],
      functionSignature:{ parameters:fields.map(([_,key,type]) => ({
        name:key, declarationFragments:[{kind:"text", spelling:key + ": " + type}],
      })) },
      declarationFragments:fields.flatMap(([label,,,defaults]) => [
        {kind:"externalParam", spelling:label}, {kind:"text", spelling: defaults ? ": T = .default, " : ": T, "},
      ]),
      availability:[{domain:"macOS",introduced:{major:version,minor:0}}],
    },
  ];
  return {symbols,relationships:[{kind:"conformsTo",source:"widget",target:"view"}]};
}

test("both Swift builder spellings and external model conformances produce the same calls", () => {
  const a = graph([["isOn","isOn","Binding<Bool>"],["label","label","() -> Label"]]);
  const b = structuredClone(a);
  b.relationships[0].targetFallback = "SwiftUICore.View";
  b.symbols.shift();
  for (const [i,g] of [a,b].entries()) {
    g.symbols.at(-1)!.functionSignature!.parameters![1].declarationFragments.unshift(
      {kind:"attribute",spelling:i ? "@ContentBuilder " : "@ViewBuilder "});
  }
  const [view] = candidates([a]);
  expect(candidates([b])).toEqual([view]);
  expect(view.forms).toHaveLength(1);
  expect(view.forms[0].call).toBe("Sample(isOn:label:)");
  expect(view.forms[0].declaration.bindings).toEqual({isOn:"onChange"});
  expect(view.forms[0].declaration.slots).toEqual(["label"]);
  expect(candidates([a,b])[0].initializers).toBe(1);
});

test("SwiftUI slot examples import JSX controls separately from the generic renderer", () => {
  const builder = graph([["label","label","() -> Label"]]);
  builder.symbols.at(-1)!.functionSignature!.parameters![0].declarationFragments.unshift(
    { kind: "attribute", spelling: "@ViewBuilder " });
  const slot = examples(candidates([builder])[0].forms[0]);
  const leaf = examples(candidates([graph([["value","value","Double"]])])[0].forms[0]);
  expect(slot.ts).toContain('import { Text } from "@foreign-views/swiftui";');
  for (const renderer of ["react", "solid"] as const) {
    expect(slot[renderer]).toContain(`import { nativeComponent } from "@foreign-views/${renderer}";`);
    expect(slot[renderer]).toContain(`import { Text } from "@foreign-views/swiftui/${renderer}";`);
    expect(leaf[renderer]).not.toContain("@foreign-views/swiftui/");
  }
});

test("labels, numeric specializations, actions, default arguments and OS guards survive extraction", () => {
  const a = graph([["_","title","S"],["value","value","Binding<V>"],["step","step","V.Stride",true],
    ["alignment","alignment","Alignment",true],["action","action","@MainActor () -> Void"]],27);
  a.symbols.at(-1)!.swiftGenerics = {constraints:[
    {kind:"conformance", lhs:"S",rhs:"StringProtocol"}, {kind:"conformance",lhs:"V",rhs:"Strideable"},
  ]};
  const [view] = candidates([a]);
  expect(view.initializers).toBe(1);
  expect(view.forms.map(f => f.call)).toEqual(["Sample(_:value:action:)","Sample(_:value:step:action:)"]);
  const [first,second] = view.forms;
  expect(second.declaration.props).toEqual({title:"string",value:"integer",step:"integer"});
  expect(first.declaration.events).toEqual({onChange:"integer",onPress:"void"});
  const swift = generateSwift(parseModule(manifest(first)));
  expect(swift).toContain("#available(macOS 27.0");
  expect(swift).toContain("SwiftUI.Sample(options.`title`");
  expect(combine([first])).toEqual(manifest(first));
  const [layout] = candidates([graph([["spacing","spacing","CGFloat?",true]])]);
  expect(layout.forms[1].declaration.props).toEqual({spacing:"number"});
});

test("picker bindings select a single integer adapter for input and edits", () => {
  for (const [type, adapter] of [["Date", "UnixMilliseconds"], ["Color", "SwiftUIColorRGBA8"]]) {
    const [view] = candidates([graph([["selection","selection","Binding<" + type + ">"]])]);
    expect(view.forms[0].declaration).toMatchObject({
      props: {selection:"integer"}, events:{onChange:"integer"},
      bindings:{selection:"onChange"}, adapters:{selection:adapter},
    });
    expect(generateSwift(parseModule(manifest(view.forms[0])))).toContain(adapter + ".self");
  }
});

test("unsupported parameters and unsafe names are never emitted as expressions", () => {
  for (const type of ["URL","(Int) -> Void","Binding<URL>","[Int]","Binding<String?>","F()"]) {
    const [item] = candidates([graph([["value","value",type]])]);
    expect(item.forms).toHaveLength(0);
    expect(Object.keys(item.skipped)).toHaveLength(1);
  }
  const noLabels = graph([["_","value","String"]]);
  noLabels.symbols.at(-1)!.declarationFragments = [];
  expect(candidates([noLabels])[0].forms).toEqual([]);
  expect(candidates([graph([],26,"Control()")])).toEqual([]);
  for (const name of ["unsafe()", "__proto__", "constructor", "toString"])
    expect(candidates([graph([[name,"name","String"]])])[0].forms).toEqual([]);
  const hidden = graph([]);
  hidden.symbols.at(-1)!.accessLevel = "internal";
  expect(candidates([hidden])[0].initializers).toBe(0);
  const unavailable = graph([]);
  unavailable.symbols[1].availability = [{domain:"macOS", isUnconditionallyUnavailable:true}];
  expect(candidates([unavailable])[0].forms).toEqual([]);
  const obsolete = graph([]);
  obsolete.symbols[2].availability![0].deprecated = {major:15};
  expect(candidates([obsolete])[0].forms).toEqual([]);
});

test("only per-form Swift errors eliminate a candidate, infrastructure failures remain visible", () => {
  const result = rejectedCalls([
    "Probe-000000000001.swift:12:8: error: generic parameter X could not be inferred",
    "Probe-000000000001.swift:21:1: error: second message",
    "Probe-000000000002.swift:7:1: error: only available on macOS 28",
    "Probe-000000000003.swift:1:1: note: harmless",
    "Host.swift:1:1: error: unknown module",
  ].join("\n"));
  expect([...result]).toEqual([["000000000001","Swift generic constraints"],["000000000002","Swift availability or deprecation"]]);
});
