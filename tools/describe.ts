import { parseArgs } from "node:util";
import { componentNames, describeComponent, type Description, type Property } from "@foreign-views/core/describe";

function print({ name, toolkit, kind, props, handlers, example, notes }: Description) {
  const line = ([key, value]: [string, Property]) =>
    "  " + (key + (value.required ? "" : "?")).padEnd(19) + value.type + (value.doc ? "   " + value.doc : "");
  function group(title: string, items: [string, Property][]) {
    if (items.length) console.log("\n" + title + "\n" + items.map(line).join("\n"));
  }
  const pkg = "@foreign-views/" + toolkit;
  console.log(name + "  ·  " + kind + "  ·  ? marks optional props");
  console.log("  TypeScript  " + pkg + "\n  React       " + pkg + "/react\n  Solid       " + pkg + "/solid\n\n  " + example);
  for (const note of notes) console.log("  " + note);
  group("Props", Object.entries(props).filter(([,p]) => !p.shared));
  group("Handlers", Object.entries(handlers));
  group("Shared style", Object.entries(props).filter(([,p]) => p.shared));
}

const { positionals, values } = parseArgs({ args: process.argv.slice(2), allowPositionals: true,
  options: { json: { type: "boolean" }, all: { type: "boolean" }, help: { type: "boolean", short: "h" } } });
const name = componentNames.find(n => n.toLowerCase() === positionals[0]?.toLowerCase());
const usage = "bun run describe [Component | --all] [--json]";
if (values.help) console.log(usage);
else if (positionals.length && (!name || values.all || positionals.length !== 1)) {
  console.error("Expected " + usage + "\n" + componentNames.join(", "));
  process.exitCode = 1;
} else if (!name && !values.all) {
  console.log(values.json ? JSON.stringify(componentNames) : usage + "\n\n" + componentNames.join("\n"));
} else {
  const descriptions = (name ? [name] : componentNames).map(describeComponent);
  if (values.json) console.log(JSON.stringify(name ? descriptions[0] : descriptions, null, 2));
  else for (const data of descriptions) print(data);
}
