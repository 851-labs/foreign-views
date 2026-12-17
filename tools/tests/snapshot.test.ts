import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Run the actual command with an inert renderer in a private working directory.
// A hung command must fail the test well before the native startup deadline.
function snapshot(renderer: string) {
  const cwd = mkdtempSync(join(tmpdir(), "foreign-views-snapshot-"));
  try {
    mkdirSync(join(cwd, "tools/cli"), { recursive: true });
    writeFileSync(join(cwd, "tools/cli/dev.ts"), renderer);
    writeFileSync(join(cwd, "preview.png"), "previous");
    const result = Bun.spawnSync([process.execPath, join(import.meta.dir, "../snapshot.ts"), "pulse", "preview.png"], {
      cwd, timeout: 3000, env: { ...process.env, FOREIGN_VIEWS_OFFSCREEN: "1", FOREIGN_VIEWS_VISIBLE_TESTS: "0" },
    });
    expect(readdirSync(cwd).sort()).toEqual(["preview.png", "tools"]);
    return { code: result.exitCode, error: result.stderr.toString(), frame: readFileSync(join(cwd, "preview.png"), "utf8") };
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

test.each([
  ["signal SIGTERM", 'process.kill(process.pid, "SIGTERM")'],
  ["exit code 7", "process.exit(7)"],
])("snapshot reports %s promptly and preserves the previous file", (reason, renderer) => {
  const { code, error, frame } = snapshot(renderer);
  expect(code).toBe(1);
  expect(error).toContain("No snapshot for pulse (" + reason + ")");
  expect(frame).toBe("previous");
});

test("snapshot accepts a frame published just before exit", () => {
  const { code, error, frame } = snapshot('await Bun.write(process.env.FOREIGN_VIEWS_SNAPSHOT!, "current")');
  expect(code, error).toBe(0);
  expect(frame).toBe("current");
});
