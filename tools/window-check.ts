// Launch a real window in an isolated process. Always reap it, even when a
// native startup failure or a failed assertion prevents ordinary shutdown.
import { strict as assert } from "node:assert";
import type { CommitStats } from "@foreign-views/core";

export async function checkWindow(
  command: string[],
  options: { cwd?: string; env?: Record<string, string>; expectedRejections?: number; startupTimeout?: number },
  test: (app: { pid: number; commits: CommitStats[]; until: (predicate: () => boolean, label: string) => Promise<void> }) => Promise<void>,
) {
  const child = Bun.spawn(command, {
    cwd: options.cwd, stdout: "pipe", stderr: "pipe",
    env: { ...process.env, FOREIGN_VIEWS_TRACE: "1", FOREIGN_VIEWS_SNAPSHOT: "", ...options.env },
  });
  const commits: CommitStats[] = [];
  let stdout = "", stderr = "";
  async function read(stream: ReadableStream<Uint8Array>, output: (s: string) => void) {
    const decoder = new TextDecoder();
    for await (const chunk of stream) output(decoder.decode(chunk, { stream: true }));
  }
  let pending = "";
  const logs = [
    read(child.stdout, text => {
      stdout += text;
      const lines = (pending + text).split("\n");
      pending = lines.pop()!;
      for (const line of lines) if (line.startsWith("commit {")) commits.push(JSON.parse(line.slice(7)));
    }),
    read(child.stderr, text => stderr += text),
  ];
  async function until(predicate: () => boolean, label: string) {
    const deadline = performance.now() + (commits.length ? 15_000 : options.startupTimeout ?? 15_000);
    while (!predicate()) {
      if (child.exitCode != null || performance.now() >= deadline) throw Error("Failed " + label);
      await Bun.sleep(35);
    }
  }
  try {
    try {
      await until(() => commits.length > 0, "first native commit");
      assert(commits[0].nodes > 0 && commits[0].bytes > 0);
      await test({ pid: child.pid, commits, until });
      assert(child.exitCode == null && child.signalCode == null, "Unexpected exit");
    } finally {
      if (child.exitCode == null) child.kill("SIGTERM");
      const stop = setTimeout(() => child.kill("SIGKILL"), 4000);
      try { await child.exited; } finally { clearTimeout(stop); }
      await Promise.all(logs);
    }
    assert.equal(child.exitCode, 0, "Window did not shut down gracefully");
    assert.equal(commits.at(-1)?.nodes, 0, "Root was not unmounted");
    assert.equal((stderr.match(/Swift rejected/g) ?? []).length, options.expectedRejections ?? 0, "Native rejections");
    assert.doesNotMatch(stderr, /Unhandled|TypeError:|ReferenceError:|Failed to open|fatal error:/i);
  } catch (err) {
    console.error(command.join(" "), stdout.slice(-1300), stderr.slice(-1300));
    throw err;
  }
}
