import { parseArgs } from "node:util";
import { catalog } from "./sdk/catalog";
import { scan } from "./appkit/compiler";

const help = `bun run appkit [NSControlSubclass] [--json | --html | --emit [--props a,b] [--bind key | --press]]

  bun run appkit                                  List controls on this Mac
  bun run appkit --html > AppKit.html            Browse setters and prepare a module offline
  bun run appkit NSSlider                         Show checked properties and their owners
  bun run appkit NSSlider --props minValue,maxValue,isContinuous --bind doubleValue --emit
  bun run appkit NSSwitch --bind state --emit
  bun run appkit NSButton --props title --press --emit

The compiler checks the selected properties and initializer. Your app supplies
valid values and any control-specific setup. Use layout for enabled state.`;

async function main() {
  const {positionals,values} = parseArgs({args:process.argv.slice(2),allowPositionals:true,
    options:{ json:{type:"boolean"}, html:{type:"boolean"}, emit:{type:"boolean"}, help:{type:"boolean"}, props:{type:"string"},
      bind:{type:"string"}, press:{type:"boolean"} }});
  if (values.help) return console.log(help);
  const [name] = positionals;
  const props = values.props === undefined ? [] : values.props.split(",");
  const member = /^[a-z][A-Za-z0-9_]{0,63}$/;
  if (positionals.length > 1 || name !== undefined && !/^[a-zA-Z][a-zA-Z0-9]{0,63}$/.test(name) ||
      [values.json,values.html,values.emit].filter(Boolean).length > 1 || values.emit && !name || values.press && values.bind !== undefined ||
      !values.emit && (values.press || values.props !== undefined || values.bind !== undefined) ||
      values.bind !== undefined && !member.test(values.bind) || props.some(k => !member.test(k))) throw Error(help);
  const index = await scan(name,values.emit ? {props,bind:values.bind,press:values.press} : undefined);
  if (values.html) return console.log(await catalog("AppKit", index));
  if (values.json || values.emit) return console.log(JSON.stringify(values.emit ? index.module : index,null,2));
  console.log("macOS " + index.sdk + " SDK · " + index.target);
  if (!name) {
    console.log(index.setters + " checked setters across " + index.supported + " of " + index.types + " NSControl subclasses");
    for (const control of index.controls) console.log("  " + control.name.padEnd(25) + (control.fields.length || "Use Swift"));
    console.log("\nRun bun run appkit NSSlider to see properties or --help for export examples.");
    return;
  }
  const entry = index.controls[0];
  console.log("\n" + entry.name + " · " + entry.fields.length + " checked setters\n");
  for (const f of entry.fields) {
    console.log("  " + f.name.padEnd(29) + f.type.padEnd(11) + f.owner +
      (f.minimumMacOS ? " · macOS " + f.minimumMacOS + "+" : ""));
    if (f.adapter) console.log("    Uses " + f.adapter);
  }
  console.log("\nUse --json for skipped fields and reasons. Use --help for export examples.");
}
try { await main(); } catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
