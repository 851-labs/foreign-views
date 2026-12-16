import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { startHotSession } from "../src/session";

// Keep the entry in the checkout so both compilers can resolve workspace imports.
export async function withSessionEntry(run: (entry: string) => Promise<void>) {
  await mkdir(".build", { recursive: true });
  const dir = await mkdtemp(resolve(".build/session-test-"));
  const stop = startHotSession();
  try { await run(dir + "/App.tsx"); }
  finally { stop(); await rm(dir, { recursive: true, force: true }); }
}
