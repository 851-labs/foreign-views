import { test } from "bun:test";
import { resolve } from "node:path";
import { $ } from "bun";

// The native renderer uses Bun's Worker and JSX types. Keep it outside the site's DOM compilation.
test("the native playground has current bindings, type-checks and handles Replay", async () => {
  const root = resolve(import.meta.dir, "../..");
  await $`bun tools/modules.ts --check docs/playground`.cwd(root).quiet();
  await $`bun --no-install tsc -p docs/playground`.cwd(root).quiet();
  await $`bun test ./docs/playground/Spring.test.ts`.cwd(root).quiet();
}, 20_000);
