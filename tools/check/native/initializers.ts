import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { nativeDebug } from "../../../packages/core/src/native-paths";
import { generateSwift, parseModule } from "@foreign-views/core/generator";
import { request } from "@foreign-views/core/inspect/client";
import { bindings, buildModules } from "../../cli/modules";
import { checkWindow } from "../window-check";
import { reading } from "../../starters/reading";
import readingModule from "../../starters/reading-module.json";
import adapters from "../../../packages/core/tests/fixtures/adapters/module.json";

const common = `
import { nativeCapabilities, supportsNativeView } from "@foreign-views/core";
import * as api from "./foreign-views.generated";
export const windowOptions = {
  host: "swiftui" as const, title: "Native system controls", width: 410, height: 300,
  requires: api.requiredViews.filter(view => view !== api.FutureControl),
};
function checkAvailability() {
  const caps = nativeCapabilities();
  if (supportsNativeView(api.FutureControl, caps)) throw Error("Linked unavailable control");
  if (!supportsNativeView(api.Details, caps)) throw Error("Missing DisclosureGroup");
}
`;
const imperative = common + `
import { batch } from "@foreign-views/appkit";
import { Button, Text, VStack } from "@foreign-views/swiftui";
export default function App() {
  checkAvailability();
  const result = new Button({label:"Waiting", disabled:true, onPress() {}});
  const checks = new api.ActionChecksView({phase:0, layout:{height:1}, onResult: msg => result.set({label:msg})});
  const summary = new api.SummaryLabelView({text:"Disabled"});
  const indicator = new api.IndicatorView({fraction:0}, {caption:new Text("Status")});
  const detail = new api.DetailsView({expanded:true}, {content:summary, label:new Text("Details")});
  const toggle = new api.NotificationsView({enabled:false, onChange(value, edit) {
    if (value && edit.isCurrent() && edit.revision === 1) update(true);
  }}, {caption:new Text("Notifications")});
  const reset = new api.ResetView({locked:true, onReset() { if (toggle.props.enabled) update(false); }}, {caption:new Text("Reset")});
  function update(enabled: boolean) {
    batch(() => {
      toggle.set({enabled});
      reset.set({locked:!enabled});
      summary.set({text:enabled ? "Enabled" : "Disabled"});
      indicator.set({fraction:enabled ? 1 : 0});
      checks.set({phase:enabled ? 1 : 2});
    });
  }
  return new api.ActionSceneView({}, [new VStack([toggle, detail, indicator, reset, result, checks], {spacing:10, insetX:24})]);
}
`;

function jsx(solid: boolean) {
  const adapter = solid ? "solid" : "react";
  const read = solid ? "phase()" : "phase";
  return (solid ? "/** @jsxImportSource @foreign-views/solid */\n" : "") + common + `
import { nativeComponent } from "@foreign-views/${adapter}";
import { Button, Text, VStack } from "@foreign-views/swiftui/${adapter}";
import { ${solid ? "createSignal" : "useState"} as state } from "${solid ? "solid-js" : "react"}";
const ActionScene = nativeComponent(api.ActionScene);
const Toggle = nativeComponent(api.Notifications);
const Reset = nativeComponent(api.Reset);
const Summary = nativeComponent(api.SummaryLabel);
const Details = nativeComponent(api.Details);
const Indicator = nativeComponent(api.Indicator);
const Checks = nativeComponent(api.ActionChecks);
export default function App() {
  checkAvailability();
  const [phase, setPhase] = state(0);
  const [result, setResult] = state("Waiting");
  return <ActionScene><VStack spacing={10} insetX={24}>
    <Toggle enabled={${read} === 1} slots={{caption:<Text>Notifications</Text>}}
      onChange={(value, edit) => { if (value && edit.isCurrent() && edit.revision === 1) setPhase(1); }} />
    <Details expanded={true} slots={{
      content:<Summary text={${read} === 1 ? "Enabled" : "Disabled"} />, label:<Text>Details</Text>,
    }} />
    <Indicator fraction={${read} === 1 ? 1 : 0} slots={{caption:<Text>Status</Text>}} />
    <Reset locked={${read} !== 1} onReset={() => { if (${read} === 1) setPhase(2); }} slots={{caption:<Text>Reset</Text>}} />
    <Button disabled onPress={() => {}} label={${solid ? "result()" : "result"}} />
    <Checks phase={${read}} layout={{height:1}} onResult={setResult} />
  </VStack></ActionScene>;
}
`;
}

function testReader(adapter: "appkit" | "react" | "solid") {
  const start = `import Reader, { windowOptions as options } from "./Book-${adapter}";
import * as api from "./foreign-views.generated";
export const windowOptions = {
  ...options, height:410, requires: options.requires.filter(view => view !== api.FutureControl),
};
`;
  if (adapter === "appkit") return start + `
import { Button, VStack } from "@foreign-views/swiftui";
export default function App() {
  const status = new Button({label:"Waiting",disabled:true,onPress() {}});
  const probe = new api.ActionChecksView({phase:-1, layout:{height:1}, onResult: label => status.set({label})});
  return new api.ActionSceneView({},[new VStack([status, Reader(), probe])]);
}
`;
  const solid = adapter === "solid";
  return (solid ? "/** @jsxImportSource @foreign-views/solid */\n" : "") + start + `
import { nativeComponent } from "@foreign-views/${adapter}";
import { Button, VStack } from "@foreign-views/swiftui/${adapter}";
import { ${solid ? "createSignal" : "useState"} as state } from "${solid ? "solid-js" : "react"}";
const Scene = nativeComponent(api.ActionScene);
const Probe = nativeComponent(api.ActionChecks);
export default function App() {
  const [label,setLabel] = state("Waiting");
  return <Scene><VStack>
    <Button label={${solid ? "label()" : "label"}} disabled onPress={() => {}} />
    <Reader />
    <Probe phase={-1} layout={{height:1}} onResult={setLabel} />
  </VStack></Scene>;
}
`;
}

await mkdir(".build", { recursive:true });
const dir = await mkdtemp(resolve(".build/initializers-"));
const file = (path: string) => join(dir,path);
try {
  const fixtures = "../../packages/core/tests/fixtures/";
  const controls = fixtures + "initializers";
  await mkdir(file("reading"));
  await writeFile(file("reading/module.json"), JSON.stringify({...readingModule,module:"ReadingControls"}));
  await writeFile(file("foreign-views.json"), JSON.stringify({ modules:[controls, fixtures + "actions", "./reading"] }));
  await bindings(dir, false);
  await buildModules(dir, "debug");

  async function compile(raw: unknown, expectedError?: RegExp, sources: string[] = []) {
    const probe = file("Probe.swift");
    await writeFile(probe, generateSwift(parseModule(raw)));
    const swift = Bun.spawn(["xcrun", "--sdk", "macosx", "swiftc", "-typecheck", "-swift-version", "6", "-warnings-as-errors",
      "-I", nativeDebug, "-I", join(nativeDebug, "Modules"), probe, ...sources], {stdout:"ignore", stderr:"pipe"});
    const diagnostics = await new Response(swift.stderr).text();
    const exit = await swift.exited;
    if (expectedError) {
      assert.notEqual(exit, 0, "An invalid SwiftUI call compiled");
      assert.match(diagnostics, expectedError);
    } else assert.equal(exit, 0, diagnostics);
  }
  const types = [file(fixtures + "adapters/Percent.swift")];
  await compile(adapters, undefined, types);
  const mismatch = structuredClone(adapters);
  mismatch.views[0].props.gain = "number";
  mismatch.views[0].events!.onChange = "number";
  await compile(mismatch,/cannot convert value of type.*Double/,types);
  const raw = await Bun.file(file(controls + "/module.json")).json();
  const init = raw.views[0].initializer;
  init.arguments[0].label = "incorrectArgument";
  await compile(raw,/incorrectArgument/);
  init.arguments[0].label = "isOn";
  init.modifiers = [{name:"invalidStyleName",arguments:[]}];
  await compile(raw,/invalidStyleName/);
  init.modifiers = [{name:"toggleStyle",arguments:[{label:"_",member:"invalidStyleMember"}]}];
  await compile(raw,/invalidStyleMember/);
  init.modifiers = [{name:"disabled",arguments:[{label:"_",literal:"yes"}]}];
  await compile(raw,/Bool/);
  // Quotes, controls and a Swift interpolation marker must remain data.
  init.modifiers = [{name:"help",arguments:[{label:"_",literal:'"🌊\\(invalidExpression())\n\u0000'}]}];
  await compile(raw);
  // Fields used only in a modifier also need their native contexts.
  await compile({module:"PopoverFixture",views:[{
    name:"fixture.popover@1",type:"Showing",kind:"swiftui",
    props:{title:"string", visible:"boolean"}, events:{onLoad:"void", onEdit:"boolean"},
    bindings:{visible:"onEdit"}, slots:["body"],
    initializer:{type:"Text", arguments:[{label:"_",value:"title"}], modifiers:[
      {name:"accessibilityLabel",arguments:[{label:"_",value:"title"}]},
      {name:"onAppear",arguments:[{label:"perform", action:"onLoad"}]},
      {name:"popover",arguments:[{label:"isPresented",binding:"visible"},{label:"content",slot:"body"}]},
    ]},
  }]});
  const entries: Record<string,string> = { "App.ts":imperative, "React.tsx":jsx(false), "Solid.tsx":jsx(true) };
  for (const adapter of ["appkit","react","solid"] as const) {
    const suffix = adapter === "appkit" ? ".ts" : ".tsx";
    await writeFile(file("Book-" + adapter + suffix),reading(adapter,"Reader")["src/App" + suffix]);
    entries["Reader-" + adapter + suffix] = testReader(adapter);
  }
  for (const [name, source] of Object.entries(entries)) await writeFile(file(name), source);
  const config = file("tsconfig.json");
  await writeFile(config, JSON.stringify({
    extends:"../../tsconfig.json", include:["*.ts","*.tsx"],
  }));
  const tsc = Bun.spawn(["bun", "--no-install", "tsc", "--project", config], { stdout:"inherit", stderr:"inherit" });
  assert.equal(await tsc.exited, 0);
  for (const name of Object.keys(entries)) {
    await checkWindow([process.execPath, "tools/cli/dev.ts", ...(name === "Solid.tsx" ? ["--solid"] : []), file(name), "--inspect"],
      { env:{FOREIGN_VIEWS_INSPECT_LABELS:"1"} }, async ({ pid, commits }) => {
        let status: string | undefined;
        for (let i = 0; i < 200; i++) {
          status = (await request(pid, {cmd:"tree", kind:"button"})).nodes[0]?.label;
          if (status && status !== "Waiting") break;
          await Bun.sleep(35);
        }
        assert.equal(status, "verified", name + " failed at " + status);
        assert.equal((await request(pid, {cmd:"info"})).errors, 0);
        assert(commits.length >= 4);
        assert(commits.every(c => c.nodes === commits[0].nodes));
        console.log(name, name.startsWith("Reader-") ? "· live Stepper, Toggle and reset" :
          "· manifest-only SwiftUI · native Toggle and Button · DisclosureGroup label updated · availability verified");
      });
  }
} finally {
  await rm(dir, {recursive:true, force:true});
}
