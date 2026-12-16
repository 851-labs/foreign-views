import { parseArgs } from "node:util";
import { combine, scan } from "./swiftui/compiler";
import { examples } from "./swiftui/examples";

const help = `bun run swiftui [View ...] [--json | --emit | --html] [--form <id>]

  bun run swiftui                         List checked views for the local macOS SDK
  bun run swiftui Toggle                  Compare checked signatures and their props
  bun run swiftui Toggle --emit           Print a complete native/module.json
  bun run swiftui Stepper Gauge --emit    Combine controls in one module
  bun run swiftui Toggle --form ID --emit Choose a specific call from the list
  bun run swiftui --json                  Report counts, forms and wrapper reasons
  bun run swiftui --html > SwiftUI.html   Browse calls and examples offline

Generated candidates use the public SwiftUI and SwiftUICore symbol graphs.
The installed compiler checks the calls for a macOS 26.0 deployment target.
A checked call still needs an appropriate window, values and app context.`;

async function main() {
  const { positionals:names, values } = parseArgs({ args:process.argv.slice(2), allowPositionals:true,
    options: { json:{type:"boolean"}, emit:{type:"boolean"}, html:{type:"boolean"}, form:{type:"string"}, help:{type:"boolean"} } });
  if (values.help) return console.log(help);
  if ([values.json,values.emit,values.html].filter(Boolean).length > 1 ||
      values.emit && !names.length || values.form !== undefined &&
      (names.length !== 1 || !/^[a-f0-9]{12}$/.test(values.form)) ||
      names.some(n => !/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(n)) ||
      new Set(names.map(n => n.toLowerCase())).size !== names.length) throw Error(help);
  const result = await scan({names,form:values.form,emit:values.emit});
  if (values.json) return console.log(JSON.stringify(result,null,2));
  if (values.html) {
    const template = await Bun.file(import.meta.dir + "/swiftui/catalog.html").text();
    const data = JSON.stringify({ ...result, samples:Object.fromEntries(
      result.views.flatMap(view => view.forms.map(form => [form.id,examples(form)]))
    ) }).replaceAll("<","\\u003c");
    return console.log(template.replace("__SWIFTUI_DATA__", () => data));
  }
  if (values.emit) {
    const missing = result.views.find(v => !v.forms.length);
    if (missing) throw Error(missing.name + " needs a Swift adapter. " + Object.keys(missing.skipped).join(", "));
    return console.log(JSON.stringify(combine(result.views.map(v => v.forms[0])),null,2));
  }
  console.log("macOS " + result.sdk + " SDK · " + result.target);
  if (!names.length) {
    console.log(result.calls + " checked calls · " + result.supported + " of " + result.types +
      " top-level view structs · " + result.initializers + " public initializers inspected");
    console.log("\nChecked by Swift\n" + result.views.filter(v => v.forms.length)
      .map(v => v.name + " (" + v.forms.length + ")").join(", "));
    console.log("\nNo verified call in this index\n" + result.views.filter(v => !v.forms.length).map(v => v.name).join(", "));
    console.log("\nRun bun run swiftui Toggle to inspect a control. Add --emit for module.json.");
  } else for (const entry of result.views) {
    console.log("\nSwiftUI." + entry.name + " · " + entry.forms.length + " checked call(s)");
    for (const { id,call,declaration:d } of entry.forms) {
      const os = d.initializer.minimumMacOS;
      const fields = [...Object.entries(d.props), ...Object.entries(d.events)]
        .map(([key,type]) => key + ": " + type + (d.adapters?.[key] ? " (" + d.adapters[key] + ")" : ""))
        .concat((d.slots ?? []).map(key => key + ": View"));
      console.log("  " + id + "   " + call + (os ? "   macOS " + os + "+" : "") +
        (fields.length ? "\n                 " + fields.join(", ") : ""));
    }
    if (entry.forms.length) console.log("\nbun run swiftui " + entry.name + " --emit");
    else console.log("Use a Swift view in native/module.json. See docs/modules.md.");
    if (Object.keys(entry.skipped).length) console.log("Skipped · " + Object.keys(entry.skipped).join(", "));
  }
}
try { await main(); } catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
