import { $ } from "bun";
import { basename, resolve } from "node:path";
import { sourceDirectory } from "./project";
import { targets, windowTargets } from "./targets";
import { buildApplication } from "./release";

const args = process.argv.slice(2);
const flags = ["--all", "--project", "--dist", "--jsc", "--solid", "--preview", "--all-native", "--open"];
const unknown = args.find(arg => arg.startsWith("-") && !flags.includes(arg));
if (unknown) throw Error("Unknown build option " + unknown + ". Expected one of " + flags.join(", "));
if (process.env.FOREIGN_VIEWS_OFFSCREEN === "1" && args.includes("--open")) {
  throw Error("--open launches a visible app. Omit it when building offscreen.");
}
const custom = args.includes("--project");
const jsc = args.includes("--jsc");
const input = args[args.indexOf("--project") + 1];
if (custom && (!input || input.startsWith("-") || args.includes("--all")))
  throw Error("Use --project <app-directory> with src/main.ts or main.ts");
// Resolve --project in the caller’s directory before running the SDK tools.
const project = custom ? resolve(input) : undefined;
process.chdir(resolve(import.meta.dir, ".."));
const dist = args.includes("--dist");
const preview = args.includes("--preview");
if (preview && (project || args.length !== 2 || !args.includes("swatchbook")))
  throw Error("Use bun run snapshot swatchbook for a Swift host preview");
if (dist && !project) throw Error("--dist requires --project <app-directory>");
const names = args.filter(arg => !arg.startsWith("-"));
const all = jsc ? windowTargets : Object.keys(targets);
const selected = project ? [basename(project)] : args.includes("--all") ? all : names.length ? names : ["pulse"];
if (jsc && !project && selected.includes("swatchbook")) throw Error("Swatchbook already uses Swift and JavaScriptCore");
if (jsc && args.includes("--all"))
  console.log("Building JavaScriptCore windows. Skipping the Bun-only demos and Swatchbook.");
if (project) {
  if (names.length !== 1 || !/^[A-Za-z][A-Za-z0-9-]{0,79}$/.test(selected[0]))
    throw Error("Choose one project directory with a name containing letters, digits and hyphens");
  if (!await Bun.file(resolve(sourceDirectory(project), "main.ts")).exists()) throw Error("Expected src/main.ts or main.ts in " + project);
} else if (!selected.every(key => Object.hasOwn(targets, key))) {
  throw Error("Choose " + Object.keys(targets).join(", ") + ", --all or --project <app-directory>");
}
await $`bun tools/schema.ts --check`;
await $`swift tools/Icons.swift ${project ? ["waveform"] : selected}`;

for (const key of selected) {
  const name = project ? key : targets[key as keyof typeof targets];
  const dir = project ?? "apps/" + key;
  const embedded = !project && key === "swatchbook";
  const solid = project ? args.includes("--solid") : key === "pulse-solid";
  const id = (project ? "local.foreign-views.project." : "local.foreign-views.") + key + (jsc ? ".jsc" : "");
  const app = dist && project ? resolve(project, "dist", jsc ? "jsc" : "", name + ".app")
    : (jsc ? ".build/jsc/" : project ? ".build/apps/" : preview ? ".build/preview/" : "") + name + ".app";
  const icon = ".build/" + (project ? "waveform" : key) + ".iconset";
  await buildApplication({ name, dir, id, app, icon, embedded, preview, solid, jsc, allNative: args.includes("--all-native") });
  console.log("Built " + app);
  if (args.includes("--open")) await $`open -n ${app}`;
}
