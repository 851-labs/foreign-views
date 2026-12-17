import { expect, test } from "bun:test";
import { resolve } from "node:path";
import ts from "typescript";
import { notes } from "../scripts/reference/notes";

const root = resolve(import.meta.dir, "../..");

test("package examples type-check as independent modules against the SDK", () => {
  // Use the SDK's Bun and JSX types. The website's DOM types can mask invalid native children.
  const { config, error } = ts.readConfigFile(resolve(root, "tsconfig.json"), ts.sys.readFile);
  if (error) throw Error(ts.flattenDiagnosticMessageText(error.messageText, "\n"));
  const { options, errors } = ts.convertCompilerOptionsFromJson(config.compilerOptions, root);
  const declarations = config.files.map((file: string) => resolve(root, file));
  const samples = new Map<string, string>();
  for (const [key, note] of Object.entries(notes)) {
    for (const [index, example] of (note.examples ?? []).entries()) {
      const language = example.language ?? "ts";
      if (language !== "ts" && language !== "tsx") continue;
      // Folio's service and record examples import the app's actual generated contracts.
      const dir = example.code.includes("./foreign-views.generated") ? "apps/folio/src" : "";
      const file = resolve(root, dir, `example-${key}-${index + 1}.${language}`);
      expect(example.code.trim(), file).toBeTruthy();
      samples.set(file, example.code);
    }
  }
  // Catch a missing group of examples while including new snippets automatically.
  expect(samples.size).toBeGreaterThanOrEqual(126);

  // Share one program, never evaluate a snippet or write it into the checkout.
  const host = ts.createCompilerHost(options);
  host.readFile = file => samples.get(resolve(file)) ?? ts.sys.readFile(file);
  const program = ts.createProgram([...declarations, ...samples.keys()], options, host);
  const diagnostics = [...errors, ...program.getOptionsDiagnostics(), ...program.getGlobalDiagnostics()];
  for (const file of samples.keys()) {
    const source = program.getSourceFile(file);
    if (!source) throw Error("Missing package example " + file);
    diagnostics.push(...program.getSyntacticDiagnostics(source), ...program.getSemanticDiagnostics(source));
  }
  if (diagnostics.length) throw Error(ts.formatDiagnosticsWithColorAndContext(diagnostics, host));
}, 20_000);
