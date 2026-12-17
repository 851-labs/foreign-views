import { expect, test } from "bun:test";
import { libraryPath, openLibrary, openNative } from "../src/native";
import { nativeCapabilities } from "../src/runtime";
import { EventID } from "../src/schema";
import { Packet } from "../src/wire";
import { transport } from "./runtime-transport";

const window = { title: "Log — 測試", width: 420, height: 260 };
const button = { name: "test.button@1", props: {}, events: {} };

test("only development hosts accept a library override", () => {
  const app = "/Apps/Log.app/Contents/MacOS/Log";
  expect(libraryPath("/$bunfs/root", app, "/other.dylib")).toBe("/Apps/Log.app/Contents/Frameworks/libForeignViewsNative.dylib");
  expect(libraryPath("/sdk/packages/core/src", app)).toBe("/sdk/packages/native/.build/debug/libForeignViewsNative.dylib");
  expect(libraryPath("/sdk/packages/core/src", app, "/other.dylib")).toBe("/other.dylib");
});

test("the bridge checks the ABI and both phases of reading the module manifest", () => {
  using host = transport();
  host.version++;
  expect(openLibrary).toThrow("ABI mismatch");
  host.version--;
  expect(nativeCapabilities()).toEqual([{name: button.name, kind: "appkit", children: false}]);
  for (const count of [0, -1, 4 * 1024 * 1024 + 1]) {
    host.count = count;
    expect(nativeCapabilities).toThrow("Could not read");
  }
  host.count = host.manifest.length + 1;
  expect(nativeCapabilities).toThrow("Invalid native component manifest");
  host.count = host.manifest.length;
  host.manifest.fill(0);
  expect(nativeCapabilities).toThrow(SyntaxError);
});

test("window requirements are checked before opening and omitted from the native options", () => {
  using host = transport();
  const missing = { ...button, children: true };
  expect(() => openNative({ ...window, requires: [missing] }, false)).toThrow("incompatible native component");
  expect(host.options).toBeEmpty();
  host.accept = false;
  expect(() => openNative({ ...window, requires: [button] }, false)).toThrow("Failed to open");
  expect(JSON.parse(host.options[0])).toEqual({ ...window, inspect: false });
  expect(host.input).toBeNull();
  host.accept = true;
  const native = openNative(window, false);
  try {
    expect(native.geometry(1)).toBeUndefined();
    expect(host.geometry).toBeEmpty();
  } finally { native.close(); }
  expect(host.closes).toBe(1);
});

test("borrowed input is copied before the native buffer changes, then drained in order", () => {
  using host = transport();
  const native = openNative(window, true);
  try {
    const text = { id: 8, event: EventID.text, number: 2, second: 0, text: "a\0⭐️文" };
    const drag = { id: 12, event: EventID.drag, number: 0.25, second: -3.5, text: "" };
    host.emit(text);
    host.emit(drag);
    expect(native.events()).toEqual([text, drag]);
    expect(native.events()).toBeUndefined();
    expect(native.wait(40)).toBe(true);
    expect(host.waits).toEqual([40]);
    expect(native.wakeFD()).toBe(27);
    expect(native.step()).toBe(true);
    host.running = false;
    expect(native.step()).toBe(false);
    expect(native.wait(0)).toBe(false);
    const bounds = { x: 4.5, y: 5, width: 40, height: 25 };
    expect(native.geometry(5)).toEqual({ id: 5, bounds });
    expect(native.geometry({ x: 8.25, y: 21 })).toEqual({ id: 7, bounds });
    expect(native.geometry(99)).toBeUndefined();
    expect(host.geometry).toEqual([[0, 5, 0, 0], [1, 0, 8.25, 21], [0, 99, 0, 0]]);
    native.report("x".repeat(3000));
    expect(host.reports).toEqual(["x".repeat(2600)]);
  } finally { native.close(); }
  expect(host.input).toBeNull();
});

test("rejected view updates and service requests or cancellations have distinct diagnostics", () => {
  using host = transport();
  const native = openNative(window, false);
  try {
    host.accept = false;
    const view = new Packet();
    view.patch(1, {}, { text: "new title" });
    expect(() => native.submit(view.finish())).toThrow("rejected a view update");
    for (const call of [{ name: "test.log@1", contract: "0".repeat(32), payload: "{}" }, undefined]) {
      const packet = new Packet();
      packet.service(1, call);
      expect(() => native.submit(packet.finish())).toThrow("rejected a service call");
    }
    expect(host.packets.map(packet => packet[8])).toEqual([2, 5, 6]);
  } finally { native.close(); }
});
