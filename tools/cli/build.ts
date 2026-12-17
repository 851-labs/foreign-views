import { $ } from "bun";
import { basename, resolve } from "node:path";
import { hasDemos, requireDemo, sdkRoot, sourceDirectory, usageError } from "./project";
import { demoHelp, targets, windowTargets } from "./targets";

const args = process.argv.slice(2);
const flags = ["--all", "--project", "--dist", "--jsc", "--solid", "--preview", "--all-native", "--open", "--list", "--help"];
if (args.includes("--list") || args.includes("--help") || args.includes("-h")) {
  console.log(demoHelp("build", args.includes("--list"), hasDemos()));
  process.exit(0);
}
const unknown = args.find(arg => arg.startsWith("-") && !flags.includes(arg));
if (unknown) usageError("Unknown build option " + unknown + ". Expected one of " + flags.join(", "));
const names = args.filter(arg => !arg.startsWith("-"));
const projectIndex = args.indexOf("--project");
const custom = projectIndex !== -1;
const jsc = args.includes("--jsc");
const input = args[projectIndex + 1];
if (custom && (!input || input.startsWith("-") || names.length !== 1 ||
    projectIndex !== args.lastIndexOf("--project") || args.includes("--all")))
  usageError("Use --project <app-directory> with src/main.ts or main.ts");
if (args.includes("--all") && names.length) usageError("Choose named demos or --all.");
if (!custom && args.includes("--solid"))
  usageError("--solid requires --project. Use pulse-solid to build the Solid demo.");
// Resolve --project in the caller’s directory before running the SDK tools.
const project = custom ? resolve(input) : undefined;
const dist = args.includes("--dist");
const preview = args.includes("--preview");
if (preview && (project || args.length !== 2 || !args.includes("swatchbook")))
  usageError("Use bun run snapshot swatchbook for a Swift host preview");
if (dist && !project) usageError("--dist requires --project <app-directory>");
if (!project) for (const name of names) requireDemo(name, args.includes("--open") ? "start" : "build");
if (process.env.FOREIGN_VIEWS_OFFSCREEN === "1" && args.includes("--open")) {
  usageError("--open launches a visible app. Omit it when building offscreen.");
}
const all = jsc ? windowTargets : Object.keys(targets);
const selected = project ? [basename(project)] : args.includes("--all") ? all : names.length ? names : ["pulse"];
if (jsc && !project && selected.includes("swatchbook")) usageError("Swatchbook already uses Swift and JavaScriptCore");
if (jsc && args.includes("--all"))
  console.log("Building JavaScriptCore windows. Skipping the Bun-only demos and Swatchbook.");
if (project) {
  if (!/^[A-Za-z][A-Za-z0-9-]{0,79}$/.test(selected[0]))
    usageError("Choose one project directory with a name containing letters, digits and hyphens");
  if (!await Bun.file(resolve(sourceDirectory(project), "main.ts")).exists()) usageError("Expected src/main.ts or main.ts in " + project);
}
process.chdir(sdkRoot);
const { buildApplication } = await import("./release/release");
await $`bun tools/cli/schema.ts --check`;
await $`swift tools/cli/release/Icons.swift ${project ? ["waveform"] : selected}`;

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
