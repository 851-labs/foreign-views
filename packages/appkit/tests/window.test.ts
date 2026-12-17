import { expect, spyOn, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import * as core from "@foreign-views/core";
import * as watch from "@foreign-views/core/watch";
import { NSButton, NSTextField, NSWindow, runApp } from "@foreign-views/appkit";
import { devAppKit } from "@foreign-views/appkit/dev";

// Keep the actual renderer and root swap. Only the window and its event loop
// are replaced. Each test restores the imported functions when it leaves scope.
function memoryHost() {
  const windows: { options: core.WindowOptions; renderer: string; tree: core.HostTree; close(): void }[] = [];
  const reports: unknown[] = [];
  const open: typeof core.openRuntime = (options, create, renderer) => {
    const report = (message: unknown) => { reports.push(message); };
    const root = create(() => {}, report);
    windows.push({ options, renderer, tree: root.tree, close: root.unmount });
    return { render: root.render, close: root.unmount, report };
  };
  return { open, windows, reports };
}

const options = { title: "Review", width: 420, height: 260 };

test("runApp builds once inside launch, replaces content atomically and closes its root", () => {
  const host = memoryHost();
  using runtime = spyOn(core, "openRuntime").mockImplementation(host.open);
  using launcher = spyOn(core, "launch").mockImplementation(main => main());
  let builds = 0;
  const first = new NSTextField({ text: "Review" });
  const win = runApp(options, () => {
    expect(launcher).toHaveBeenCalledTimes(1);
    expect(host.windows).toHaveLength(0);
    builds++;
    return first;
  });
  if (!(win instanceof NSWindow)) throw Error("The launch callback must return its window");
  try {
    expect(builds).toBe(1);
    expect(host.windows[0].options).toEqual({ ...options, host: "appkit" });
    expect(host.windows[0].renderer).toBe("typescript");
    expect(win.contentView).toBe(first);
    expect(first.handle).toBeDefined();
    expect(() => { win.contentView = new NSButton({ title: "Bad", layout: { width: -1 } }); }).toThrow("layout");
    expect(win.contentView).toBe(first);
    const next = new NSButton({ title: "Approve" });
    win.contentView = next;
    expect(first.handle).toBeUndefined();
    expect(next.handle).toBeDefined();
    expect(runtime).toHaveBeenCalledTimes(1);
  } finally { win.close(); }
  expect(win.contentView?.handle).toBeUndefined();
  expect(host.reports).toEqual([]);
});

test("NSWindow honors an explicit SwiftUI host before content is attached", () => {
  const host = memoryHost();
  using runtime = spyOn(core, "openRuntime").mockImplementation(host.open);
  const win = new NSWindow({ ...options, host: "swiftui" });
  try {
    expect(host.windows[0].options.host).toBe("swiftui");
    expect(win.contentView).toBeUndefined();
  } finally { win.close(); }
});

test("development reloads keep one window, report failures and dispose each build once", async () => {
  const host = memoryHost();
  using runtime = spyOn(core, "openRuntime").mockImplementation(host.open);
  // Drive the watcher's real callbacks explicitly, independent of filesystem timing.
  let watching = true;
  let save!: () => Promise<void>;
  const files = new Set<string>();
  using watcher = spyOn(watch, "watchSources").mockImplementation((_, _tag, reload, report) => {
    save = async () => {
      try { await reload(files, () => watching); } catch (error) { report(error); }
    };
    return () => { watching = false; };
  });
  using errors = spyOn(console, "error").mockImplementation(() => {});
  const dir = await mkdtemp(join(tmpdir(), "fv-appkit-reload-"));
  const main = join(dir, "App.ts"), caption = join(dir, "caption.txt"), disposed = join(dir, "disposed");
  const entry = [
    'import { appendFileSync } from "node:fs";',
    'import { NSTextField, onHotDispose } from "@foreign-views/appkit";',
    'import title from "./caption.txt" with { type: "text" };',
    'export const windowOptions = ' + JSON.stringify(options) + ';',
    'export default function App() {',
    '  onHotDispose(() => appendFileSync(' + JSON.stringify(disposed) + ', title + " "));',
    '  return new NSTextField({ text: title, layout: { width: 120 } });',
    '}',
  ].join("\n");
  let stop: (() => void) | undefined;
  try {
    const modules = join(dir, "node_modules/@foreign-views");
    await mkdir(modules, { recursive: true });
    await symlink(resolve(import.meta.dir, ".."), join(modules, "appkit"), "dir");
    stop = devAppKit(main);
    expect(watcher).toHaveBeenCalledTimes(1);
    await Bun.write(main, "export default function MissingOptions() {}");
    await save();
    expect(String(errors.mock.calls[0][0])).toContain("windowOptions");
    expect(host.windows).toHaveLength(0);

    await Bun.write(main, entry);
    await Bun.write(caption, "First");
    await save();
    expect(host.windows).toHaveLength(1);
    const window = host.windows[0];
    expect(window.options.host).toBe("appkit");
    expect([...files].some(path => path.endsWith("/caption.txt"))).toBe(true);
    const original = window.tree.root.children[0];
    expect(original.input.text).toBe("First");
    expect(host.reports).toEqual([""]);

    await Bun.write(caption, "Rejected");
    await Bun.write(main, entry.replace("width: 120", "width: -1"));
    await save();
    expect(String(host.reports.at(-1))).toContain("layout");
    expect(window.tree.root.children[0]).toBe(original);
    expect(await readFile(disposed, "utf8")).toBe("Rejected ");

    await Bun.write(main, entry);
    await Bun.write(caption, "Second");
    await save();
    expect(runtime).toHaveBeenCalledTimes(1);
    expect(window.tree.root.children[0].input.text).toBe("Second");
    expect(host.reports.at(-1)).toBe("");
    expect(await readFile(disposed, "utf8")).toBe("Rejected First ");
    window.close();
    expect(watching).toBe(false);
    await save();
    expect(window.tree.root.children).toHaveLength(0);
    expect(await readFile(disposed, "utf8")).toBe("Rejected First Second ");
  } finally {
    stop?.();
    await rm(dir, { recursive: true, force: true });
  }
});
