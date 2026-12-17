import { parseControl } from "../../../packages/core/src/control-generator";
import type { ValueType } from "@foreign-views/core";
import type { Control, Selection } from "./properties";

// Shared by the CLI and offline browser. Only the CLI compiles the complete
// combination on the actual target and stamps its native contract.
const version = (s: string) => {
  const [major,minor] = s.split(".").map(Number);
  return major * 100 + minor;
};

export function draft(entry: Control, { props=[], bind, press }: Selection) {
  if (bind && press) throw Error("Use one binding or a press action");
  if (new Set(props).size !== props.length) throw Error("Choose each property once");
  const keys = bind && !props.includes(bind) ? props.concat(bind) : props;
  if (!keys.length && !press) throw Error("Select properties to emit with --props or --bind");
  const fields = keys.map(key => {
    const found = entry.fields.find(f => f.name === key);
    if (!found) throw Error(entry.name + "." + key + " · " + (Object.hasOwn(entry.skipped,key) ?
      entry.skipped[key] : "No verified scalar property in this SDK"));
    return found;
  });
  const minimumMacOS = fields.map(f => f.minimumMacOS).filter((v):v is string => !!v)
    .sort((a,b) => version(b) - version(a))[0];
  const values = Object.fromEntries(fields.map(f => [f.name,f.type]));
  const adapters = Object.fromEntries(fields.filter(f => f.adapter).map(f => [f.name,f.adapter!]));
  const manifest = { module:"SystemControls", views:[{
    type:"System" + entry.name, kind:"appkit", name:"system." + entry.name.toLowerCase() + "@1",
    props:values, events:(bind ? {onChange:values[bind]} : press ? {onPress:"void"} : {}) as Record<string,ValueType | "void">,
    ...(bind && {bindings:{[bind]:"onChange"}}),
    ...(Object.keys(adapters).length && {adapters}),
    control:{type:entry.name, properties:keys,...(press && {action:"onPress"}),...(minimumMacOS && {minimumMacOS})},
  }] };
  const view = manifest.views[0];
  parseControl(view.control, view);
  return manifest;
}

export function emitCommand(entry: Control, selection: Selection) {
  draft(entry, selection);
  const { bind, press } = selection;
  const keys = selection.props ?? [];
  const props = bind && keys.at(-1) === bind ? keys.slice(0, -1) : keys;
  return ["bun run appkit", entry.name, ...(props.length ? ["--props", props.join(",")] : []),
    ...(bind ? ["--bind", bind] : press ? ["--press"] : []), "--emit"].join(" ");
}

// Supply initial values through arguments so the example never guesses
// valid ranges, indices or application-specific text.
export function snippet(entry: Control, selection: Selection, adapter: "ts" | "react" | "solid") {
  const { type, props } = draft(entry, selection).views[0];
  const { bind, press } = selection;
  const ts = adapter === "ts", solid = adapter === "solid";
  const name = type + (ts ? "View" : "");
  const result: string[] = [];
  if (solid) result.push("/** @jsxImportSource @foreign-views/solid */");
  const use = solid ? "createSignal" : "useState";
  if (!ts && bind) result.push('import { ' + use + ' } from "' + (solid ? "solid-js" : "react") + '";');
  if (!ts) result.push('import { nativeComponent } from "@foreign-views/' + adapter + '";');
  result.push('import { ' + name + ' } from "./foreign-views.generated";', "");
  result.push("type Initial = {");
  for (const [key,value] of Object.entries(props))
    result.push("  " + key + ": " + (value === "integer" ? "number" : value) + ";");
  if (press) result.push("  onPress(): void;");
  result.push("};", "");
  if (ts) {
    result.push("export function makeControl(initial: Initial) {");
    if (bind) {
      result.push("  const control: " + name + " = new " + name + "({", "    ...initial,",
        "    onChange(next) { control.set({ " + bind + ": next }); },", "  });", "  return control;");
    } else result.push("  return new " + name + "(initial);");
  } else {
    result.push("const Native = nativeComponent(" + name + ");", "",
      "export function Control(initial: Initial) {");
    if (bind) {
      result.push("  const [value, setValue] = " + use + "(initial." + bind + ");",
        "  return <Native {...initial} " + bind + "={value" + (solid ? "()" : "") + "}",
        "    onChange={next => setValue(next)} />;");
    } else result.push("  return <Native {...initial} />;");
  }
  return result.concat("}","").join("\n");
}
