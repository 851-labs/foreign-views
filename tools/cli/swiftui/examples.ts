import { generateSwift, parseModule } from "@foreign-views/core/generator";
import { manifest, type Form } from "./signatures";

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const titles: Record<string,string> = {
  Toggle:"Show reading progress", Stepper:"Pages read", Button:"Add bookmark", Menu:"Library",
  TextField:"Reading notes", DisclosureGroup:"Details", Label:"Reading list", GroupBox:"Favorites",
  DatePicker:"Reading time", ColorPicker:"Bookmark color",
};
const literal = (name: string, type: string) => {
  if (type.startsWith("number")) return /spacing|radius|width|height|length/i.test(name) ? "12" : "0.5";
  if (type.startsWith("integer")) return "1";
  if (type.startsWith("boolean")) return "true";
  if (/^system(Name|Image)$/.test(name)) return '"book"';
  return JSON.stringify(cap(name));
};

function snippet({declaration: d}: Form, adapter: "ts" | "react" | "solid") {
  const sample = (name: string, type: string) =>
    d.adapters?.[name] === "UnixMilliseconds" ? "Date.UTC(2026, 5, 21, 16, 30)" :
    d.adapters?.[name] === "SwiftUIColorRGBA8" ? "0x186d67ff" :
    (name === "label" || name === "title") && type === "string" && titles[d.initializer.type] ?
      JSON.stringify(titles[d.initializer.type]) : literal(name,type);
  const type = d.type + (adapter === "ts" ? "View" : "");
  const slots = d.slots ?? [];
  const bindings = Object.entries(d.bindings ?? {});
  const props = Object.entries(d.props);
  const actions = Object.keys(d.events).filter(key => !bindings.some(([,e]) => e === key));
  const spec = 'import { ' + type + ', requiredViews } from "./foreign-views.generated";';
  const options = [
    "export const windowOptions = {",
    '  title: "' + d.initializer.type + '", width: 420, height: 300,',
    '  host: "swiftui" as const, requires: requiredViews,',
    "};",
  ];
  const lines: string[] = [];
  if (adapter === "ts") {
    if (slots.length) lines.push('import { Text } from "@foreign-views/swiftui";');
    lines.push(spec, "", ...options, "", "export default function App() {");
    const entries = [
      ...props.map(([key,typ]) => key + ": " + sample(key,typ)),
      ...bindings.map(([key,event]) => event + "(next) { control.set({ " + key + ": next }); }"),
      ...actions.map(action => action + '() { console.log("' + action + '"); }'),
    ];
    const block = (args: string[]) => args.length ? "{\n    " + args.join(",\n    ") + ",\n  }" : "{}";
    const args = [block(entries)];
    if (slots.length) args.push(block(slots.map(key => key + ': new Text("' + cap(key) + '")')));
    lines.push("  const control: " + type + " = new " + type + "(" + args.join(", ") + ");", "  return control;");
  } else {
    const solid = adapter === "solid";
    if (solid) lines.push("/** @jsxImportSource @foreign-views/solid */");
    const use = solid ? "createSignal" : "useState";
    if (bindings.length) lines.push('import { ' + use + ' } from "' + (solid ? "solid-js" : "react") + '";');
    lines.push('import { nativeComponent } from "@foreign-views/' + adapter + '";');
    if (slots.length) lines.push('import { Text } from "@foreign-views/swiftui/' + adapter + '";');
    lines.push(spec, "", ...options, "", "const Control = nativeComponent(" + type + ");", "", "export default function App() {");
    for (const [key] of bindings)
      lines.push("  const [read" + cap(key) + ", set" + cap(key) + "] = " + use + "(" + sample(key,d.props[key]) + ");");
    const attrs = [
      ...props.map(([key,typ]) => key + "={" + (d.bindings?.[key] ? "read" + cap(key) + (solid ? "()" : "") : sample(key,typ)) + "}"),
      ...bindings.map(([key,event]) => event + "={next => set" + cap(key) + "(next)}"),
      ...actions.map(name => name + '={() => console.log("' + name + '")}'),
    ];
    if (slots.length) attrs.push("slots={{\n      " +
      slots.map(key => key + ": <Text>" + cap(key) + "</Text>").join(",\n      ") + ",\n    }}");
    lines.push(...(attrs.length ? ["  return <Control", ...attrs.map(a => "    " + a), "  />;"] : ["  return <Control />;"]));
  }
  return lines.join("\n") + "\n}\n";
}

export function examples(form: Form) {
  const swift = generateSwift(parseModule(manifest(form)));
  const call = swift.split("\n").find(line => line.trimStart().startsWith("SwiftUI."))!.trim();
  return { call, ts:snippet(form,"ts"), react:snippet(form,"react"), solid:snippet(form,"solid") };
}
