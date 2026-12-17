import { expect, spyOn, test } from "bun:test";
import { chmodSync, existsSync, mkdtempSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startInspector } from "../src/inspect";
import { listInspectors, request } from "../src/inspect/client";
import { endpoint, privateDirectory } from "../src/inspect/socket";
import { HostTree } from "../src/tree";

function start() {
  const mode = process.env.NODE_ENV, enabled = process.env.FOREIGN_VIEWS_INSPECT;
  try {
    process.env.NODE_ENV = "development";
    process.env.FOREIGN_VIEWS_INSPECT = "1";
    const tree = new HostTree(() => {}, error => { throw error; });
    return startInspector({ tree, renderer: "test", dispatch() {} });
  } finally {
    if (mode === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = mode;
    if (enabled === undefined) delete process.env.FOREIGN_VIEWS_INSPECT;
    else process.env.FOREIGN_VIEWS_INSPECT = enabled;
  }
}

test("inspector directories must be private and cannot be symlinks", () => {
  const scratch = mkdtempSync(join(tmpdir(), "fv-inspect-"));
  try {
    const dir = join(scratch, "private"), link = join(scratch, "alias");
    expect(privateDirectory(dir)).toBeFalse();
    expect(privateDirectory(dir, true)).toBeTrue();
    symlinkSync(dir, link);
    expect(() => privateDirectory(link)).toThrow("owner-only");
    chmodSync(dir, 0o750);
    expect(() => privateDirectory(dir)).toThrow("owner-only");
  } finally { rmSync(scratch, { recursive: true }); }
});

test("a stale endpoint is skipped in discovery and cannot be overwritten", async () => {
  const path = endpoint(process.pid, true);
  writeFileSync(path, "stale", { mode: 0o600, flag: "wx" });
  try {
    expect(() => endpoint(process.pid, true)).toThrow("already exists");
    expect(() => endpoint(process.pid)).toThrow("No private inspector");
    expect((await listInspectors()).some(info => info.pid === process.pid)).toBeFalse();
  } finally { unlinkSync(path); }
});

test("a socket disappearing before chmod stops the new listener and allows retry", () => {
  const path = endpoint(process.pid, true);
  const exits = process.listenerCount("exit");
  const listen = Bun.listen;
  const sockets: { listen<T>(options: Bun.UnixSocketOptions<T>): Bun.UnixSocketListener<T> } = Bun;
  const binding = spyOn(sockets, "listen");
  const warning = spyOn(console, "warn").mockImplementation(() => {});
  try {
    // Remove only our real socket between bind and permission setup.
    binding.mockImplementationOnce(options => {
      const listener = listen(options);
      unlinkSync(options.unix);
      return listener;
    });
    expect(start()).toBeUndefined();
    expect(warning).toHaveBeenCalledTimes(1);
    expect(warning.mock.calls[0][0]).toContain("inspector unavailable");
    expect(process.listenerCount("exit")).toBe(exits);
    expect(existsSync(path)).toBeFalse();
  } finally { warning.mockRestore(); binding.mockRestore(); }

  const server = start();
  try {
    expect(server).toBeDefined();
    expect(endpoint(process.pid)).toBe(path);
  } finally { server?.close(); }
  expect(existsSync(path)).toBeFalse();
});

test("a peer error terminates the affected connection without stopping the inspector", async () => {
  let server: ReturnType<typeof startInspector>;
  try {
    const capture = spyOn(Bun, "listen");
    try {
      server = start();
      const handlers = capture.mock.calls[0][0].socket;
      let terminated = false;
      const failed = { terminate() { terminated = true; } } as Bun.Socket;
      handlers.error!(failed, new Error("connection reset"));
      expect(terminated).toBeTrue();
    } finally { capture.mockRestore(); }
    expect(await request(process.pid, { cmd: "info" })).toMatchObject({ renderer: "test", pid: process.pid });
  } finally { server?.close(); }
});
