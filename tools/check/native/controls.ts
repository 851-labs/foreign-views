import { strict as assert } from "node:assert";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { basename, resolve, join } from "node:path";
import { $ } from "bun";
import { nativeDebug } from "../../../packages/core/src/native-paths";
import { generateSwift, parseModule } from "@foreign-views/core/generator";
import { request } from "@foreign-views/core/inspect/client";
import { bindings, buildModules } from "../../cli/modules";
import { checkWindow } from "../window-check";
import { testWindowEnv } from "../verification";
import fixture from "../../../packages/core/tests/fixtures/controls/module.json";

const common = `import * as api from "./foreign-views.generated";
import { nativeCapabilities, supportsNativeView } from "@foreign-views/core";
export const windowOptions = {
  title:"AppKit controls", width:360, height:300,
  requires:api.requiredViews.filter(view => view !== api.FutureStepper),
};
const settings = { minValue:0, maxValue:100, isContinuous:true, layout:{width:200} };
function check() {
  if (supportsNativeView(api.FutureStepper,nativeCapabilities())) throw Error("Future stepper should be absent");
}
let onResult = (_status:string) => {};
export function onCompletion(fn: (status:string) => void) { onResult = fn; }
function summary(value: number, active: boolean) { return value + (active ? " on" : " off"); }
`;
const plain = common + `
import { column, NSButton, batch } from "@foreign-views/appkit";
export default function App() {
  check();
  const output = new api.ReadoutView({isEditable:false, stringValue:"25 off", layout:{width:160}});
  const gain = new api.GainView({...settings, level:25, onChange: value => change(Math.min(value,80),power.props.state)});
  const power = new api.ActiveView({state:false,onChange: value => change(gain.props.level,value)});
  const clear = new api.ClearView({title:"Clear",onPress: () => change(0,false)});
  const result = new NSButton({title:"Waiting",onPress() {}});
  const checks = new api.MixerChecksView({layout:{height:1},onResult(title) { result.set({title}); onResult(title); }});
  function change(level:number,state:boolean) {
    batch(() => {
      gain.set({level});
      power.set({state});
      output.set({stringValue:summary(level,state)});
    });
  }
  return column([gain,power,clear,output,result,checks],{align:"center",spacing:10,padding:24});
}
`;

function jsx(solid: boolean) {
  const adapter = solid ? "solid" : "react";
  const gain = solid ? "gain()" : "gain", power = solid ? "power()" : "power", label = solid ? "label()" : "label";
  return (solid ? "/** @jsxImportSource @foreign-views/solid */\n" : "") + common + `
import { nativeComponent } from "@foreign-views/${adapter}";
import { Button, VStack } from "@foreign-views/swiftui/${adapter}";
import { ${solid ? "createSignal" : "useState"} as state } from "${solid ? "solid-js" : "react"}";
const Gain = nativeComponent(api.Gain);
const Active = nativeComponent(api.Active);
const Clear = nativeComponent(api.Clear);
const Readout = nativeComponent(api.Readout);
const Checks = nativeComponent(api.MixerChecks);
export default function App() {
  check();
  const [gain,setGain] = state(25);
  const [power,setPower] = state(false);
  const [label,setLabel] = state("Waiting");
  return <VStack spacing={10}>
    <Gain {...settings} level={${gain}} onChange={value => setGain(Math.min(value,80))} />
    <Active state={${power}} onChange={value => setPower(value)} />
    <Clear title="Clear" onPress={() => { setGain(0); setPower(false); }}/>
    <Readout isEditable={false} stringValue={summary(${gain},${power})} layout={{width:160}}/>
    <Button label={${label}} onPress={() => {}} />
    <Checks layout={{height:1}} onResult={status=>{setLabel(status); onResult(status)}}/>
  </VStack>;
}
`;
}

await mkdir(".build",{recursive:true});
const dir = await mkdtemp(resolve(".build/mixer-"));
const file = (name:string) => join(dir,name);
try {
  const fixtures = "../../packages/core/tests/fixtures/";
  await writeFile(file("foreign-views.json"),JSON.stringify({modules:[fixtures+"controls",fixtures+"control-checks"]}));
  await bindings(dir,false);
  await buildModules(dir,"debug");

  const bad = structuredClone(fixture);
  bad.views[0].control.properties[3] = { property:"invalidValueMember", value:"level" };
  await writeFile(file("Invalid.swift"),generateSwift(parseModule(bad)));
  const result = await $`xcrun --sdk macosx swiftc -typecheck -swift-version 6 -I ${nativeDebug} -I ${nativeDebug}/Modules ${file("Invalid.swift")}`.quiet().nothrow();
  assert.notEqual(result.exitCode,0);
  assert.match(result.stderr.toString(),/invalidValueMember/);

  const apps = {"App.ts":plain,"React.tsx":jsx(false),"Solid.tsx":jsx(true)};
  for (const [name,source] of Object.entries(apps)) await writeFile(file(name),source);
  const project = file("tsconfig.json");
  await writeFile(project, JSON.stringify({
    extends:"../../tsconfig.json",include:["*.ts","*.tsx"],
  }));
  await $`bun --no-install tsc --project ${project}`;
  for (const name of Object.keys(apps)) {
    await checkWindow([process.execPath,"tools/cli/dev.ts",file(name),"--inspect"], {
      env:{FOREIGN_VIEWS_INSPECT_LABELS:"1"},
    }, async ({pid,commits}) => {
      let status: string | undefined;
      for (let n=0; n<210; n++) {
        const {nodes} = await request(pid,{cmd:"tree"});
        status = nodes.find(node=>node.label)?.label;
        if (status && status !== "Waiting") break;
        await Bun.sleep(35);
      }
      assert.equal(status,"verified",name + " failed at " + status);
      assert.equal((await request(pid,{cmd:"info"})).errors,0);
      assert(commits.length >= 4 && commits.every(c=>c.nodes===commits[0].nodes));
      console.log(name, "· 68 slider actions · corrected value · switch · clear · stable identity · verified");
    });
    const solid = name === "Solid.tsx", plain = name === "App.ts";
    const main = `
import App, { windowOptions, onCompletion } from "./${name.slice(0,name.lastIndexOf("."))}";
import { launch } from "@foreign-views/core";
${plain ? 'import { NSWindow } from "@foreign-views/appkit"' :
    solid ? 'import { openWindow } from "@foreign-views/solid"' :
    'import { openWindow } from "@foreign-views/react"; import { createElement } from "react"'}
launch(() => {
  const win = ${plain ? "new NSWindow" : "openWindow"}(windowOptions);
  onCompletion(status => {
    if (status !== "verified") throw Error("Mixer failure " + status);
    setTimeout(() => {
      console.log("Native mixer verified", crypto.randomUUID());
      win.close();
    }, 20);
  });
  ${plain ? "win.contentView = App()" : solid ? "win.render(App)" : "win.render(createElement(App))"}
});
`;
    await writeFile(file("main.ts"),main);
    await $`bun run build --project ${dir} --dist --jsc ${solid ? ["--solid"] : []}`;
    const app = basename(dir);
    const cmd = file("dist/jsc/" + app + ".app/Contents/MacOS/" + app);
    const child = Bun.spawnSync([cmd],{timeout:15_000,env:testWindowEnv()});
    assert(child.success,child.stderr.toString());
    assert.match(child.stderr.toString(),/Native mixer verified [0-9a-f-]{36}/);
    const mounts = child.stdout.toString().trim().split("\n").filter(s=>s.startsWith("commit {"))
      .map(s=>JSON.parse(s.slice(7)).nodes as number);
    assert(mounts.length >= 5 && mounts.at(-1) === 0 && mounts[0] > 0);
    assert(mounts.slice(0,-1).every(n=>n===mounts[0]));
    console.log(name,"· JavaScriptCore target-action, timer, UUID and requested close verified");
  }
} finally {
  await rm(dir,{recursive:true,force:true});
}
