// Only the explicit macOS refresh/check command loads this file.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ApiPage } from "../../src/reference/model";
import { normalizeSwiftGraphs, products, repo, snapshotPath, type SwiftSnapshot } from "./swift-graph";

function run(...args: string[]) {
  return execFileSync("xcrun", args, {
    cwd: repo, encoding: "utf8", env: { ...process.env, FOREIGN_VIEWS_OFFSCREEN: "1" },
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
}

function samples(pages: ApiPage[]) {
  return pages.flatMap(page => [
    ...page.examples ?? [],
    ...page.sections.flatMap(s => s.entries.flatMap(e => e.examples ?? [])),
  ]).filter(example => example.language === "swift");
}

export async function extractSwift(mode: "--check" | "--write", pages: () => Promise<ApiPage[]>) {
  if (process.platform !== "darwin") throw Error("Refreshing Swift symbol graphs needs macOS and Xcode.");
  const temp = mkdtempSync(join(tmpdir(), "foreign-views-reference-"));
  try {
    const manifest = JSON.parse(run("swift", "package", "dump-package"));
    const exposed = manifest.products.map((p: { name: string }) => p.name).sort();
    if (exposed.join() !== products.join()) throw Error("Update the Swift product inventory for " + exposed.join(", "));
    const minimum = manifest.platforms.find((p: { platformName: string }) => p.platformName === "macos").version;
    const triple = JSON.parse(run("swift", "-print-target-info")).target.unversionedTriple + minimum;
    const target = ["-target", triple, "-sdk", run("--sdk", "macosx", "--show-sdk-path")];

    // The debug build includes EmbeddedDebug. SwiftPM can place modules in
    // the bin directory directly or in its Modules subdirectory.
    const build = ["swift", "build", "--configuration", "debug", "--scratch-path", join(temp, "build")];
    run(...build, "--target", "ForeignViewsEmbedded");
    const bin = run(...build, "--show-bin-path");
    const modules = [bin, join(bin, "Modules")].find(dir =>
      products.every(product => existsSync(join(dir, product + ".swiftmodule"))));
    if (!modules) throw Error("Could not locate both public Swift modules under " + bin);
    const graphDir = join(temp, "graphs");
    mkdirSync(graphDir);
    for (const module of products) {
      run("swift-symbolgraph-extract", ...target, "-I", modules, "-module-name", module,
        "-minimum-access-level", "public", "-skip-synthesized-members", "-skip-inherited-docs",
        "-omit-extension-block-symbols", "-output-dir", graphDir);
    }
    const snapshot = normalizeSwiftGraphs(graphDir);
    const serialized = (s: SwiftSnapshot) => JSON.stringify(s, null, 2) + "\n";
    if (mode === "--write") {
      writeFileSync(snapshotPath, serialized(snapshot));
    } else {
      // Toolchain build numbers are provenance. Compare every declaration and
      // the deployment target, without forcing churn after an Xcode update.
      const saved = readFileSync(snapshotPath, "utf8");
      const { compiler } = JSON.parse(saved);
      if (saved !== serialized({ ...snapshot, compiler })) {
        throw Error("Swift symbol graph changed. Run bun docs/scripts/reference/swift.ts --write and review the diff.");
      }
    }
    const examples = samples(await pages());
    const unique = new Set(examples.map(e => e.code));
    for (const [index, code] of [...unique].entries()) {
      const file = join(temp, "Example" + index + ".swift");
      writeFileSync(file, code + "\n");
      try {
        run("swiftc", ...target, "-I", modules, "-swift-version", "6", "-DDEBUG",
          "-parse-as-library", "-typecheck", "-warnings-as-errors", file);
      } catch (cause) {
        throw Error("Swift example failed to typecheck. " + examples.find(e => e.code === code)?.title, { cause });
      }
    }
    console.log(`Swift reference · ${snapshot.symbols.length} declarations · ${unique.size} examples · ${snapshot.compiler}`);
  } finally {
    rmSync(temp, { force: true, recursive: true });
  }
}
