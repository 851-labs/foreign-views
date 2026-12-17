import { readFile } from "node:fs/promises";
import { benchmarks } from "../../../benchmarks/cli";
import { nativePackage } from "../../../packages/core/src/native-paths";
import { starterScripts } from "../../../tools/starters/scripts";
import type { ApiPage } from "../../src/reference/model";
import { benchmarksPage } from "./command-benchmarks";
import { checkoutPage } from "./command-checkout";
import { checksPage } from "./command-checks";
import { checkCommandFlags } from "./command-flags";
import { docsPage } from "./command-docs";
import { projectPage } from "./command-project";

const root = new URL("../../../", import.meta.url);
const readSource = (path: string) => readFile(new URL(path, root), "utf8");

function checkScripts(context: string, expected: string[], entries: string[]) {
  for (const name of expected) if (!entries.includes(name)) throw Error("Undocumented " + context + " command " + name);
  for (const name of entries) if (!expected.includes(name)) throw Error("Stale " + context + " command " + name);
  if (new Set(entries).size !== entries.length) throw Error("Duplicate " + context + " command");
}

function scripts(page: ApiPage, prefix = "") {
  const start = "bun run " + prefix;
  return page.sections.flatMap(s => s.entries).filter(e => e.name.startsWith(start)).map(e => e.name.slice(start.length));
}

export async function commandPages(read = readSource): Promise<ApiPage[]> {
  const manifest = async (file: string) => JSON.parse(await read(file)).scripts as Record<string, string>;
  const [sdk, site, native] = await Promise.all(["package.json", "docs/package.json", nativePackage + "/package.json"].map(manifest));
  const checkout = checkoutPage(), project = projectPage(), checks = checksPage(), bench = benchmarksPage(), docs = docsPage();
  const commands = [checkout, checks, bench, docs].flatMap(page => scripts(page));
  const roots = commands.map(name => name.split(" ")[0]).filter(name => name !== "--cwd");
  checkScripts("checkout", Object.keys(sdk), [...new Set(roots)]);
  checkScripts("starter", Object.keys(starterScripts("appkit")), scripts(project));
  checkScripts("docs", Object.keys(site), scripts(docs, "docs "));
  checkScripts("benchmark", Object.keys(benchmarks), scripts(bench, "bench").map(name => name.trim()));
  checkScripts("native", Object.keys(native), [checkout, checks].flatMap(page => scripts(page, "--cwd " + nativePackage + " ")));
  if (sdk.docs !== "bun run --cwd docs") throw Error("Changed docs workspace shortcut");
  if (native.build !== "swift build" || native.test !== "swift test --no-parallel") throw Error("Changed Swift workspace scripts");
  await checkCommandFlags([checkout, project, checks, bench], read);
  return [checkout, project, checks, bench, docs];
}
