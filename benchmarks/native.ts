import { $ } from "bun";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { nativePackage } from "../packages/core/src/native-paths";

// Use the same optimized sources as a shipping app without changing the
// production library's Swift flags or exporting internal types in the SDK.
export async function buildFixture(source: string, name: string) {
  const dir = resolve(import.meta.dir, "../.build/bench");
  await mkdir(dir, { recursive: true });
  const args = ["--package-path", resolve(import.meta.dir, "..", nativePackage),
    "--scratch-path", resolve(dir, "native"), "-c", "release", "-Xswiftc", "-enable-testing"];
  await $`swift build ${args}`;
  const out = (await $`swift build ${args} --show-bin-path`.text()).trim();
  const executable = resolve(dir, name);
  const file = resolve(import.meta.dir, source);
  await $`xcrun --sdk macosx swiftc -O -swift-version 6 -target ${process.arch === "arm64" ? "arm64" : "x86_64"}-apple-macos26.0 -I ${out} -I ${out}/Modules -L ${out} -lForeignViewsNative -Xlinker -rpath -Xlinker ${out} ${file} -o ${executable}`;
  return executable;
}
