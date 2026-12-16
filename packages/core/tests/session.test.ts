import { test, expect } from "bun:test";
import { hotSlot, startHotSession, withHotReload } from "../src/session";

const dev = test.skipIf(process.env.NODE_ENV === "production");

test("restoration is off unless the development runner starts a session", () => {
  expect(withHotReload(() => hotSlot("react", "draft", 1))).toBeUndefined();
  if (process.env.NODE_ENV === "production") {
    const stop = startHotSession();
    try { expect(hotSlot("solid", "draft", 1)).toBeUndefined(); }
    finally { stop(); }
  }
});

dev("restore only one unambiguous live value with the matching renderer, key and version", () => {
  const stop = startHotSession();
  const get = () => hotSlot("react", "draft", 1)!;
  try {
    expect(() => startHotSession()).toThrow("already running");
    expect(() => hotSlot("react", " ", 1)).toThrow("key");
    expect(() => hotSlot("react", "draft", 0)).toThrow("version");
    const release = get().track(() => undefined);
    const other = get().track(() => "duplicate");
    withHotReload(() => expect(get().saved).toBeUndefined());
    other();
    expect(get().saved).toBeUndefined();
    expect(() => withHotReload(() => {
      release();
      expect(withHotReload(() => get().saved)).toEqual({ value: undefined });
      expect(hotSlot("react", "draft", 2)?.saved).toBeUndefined();
      expect(hotSlot("react", "other", 1)?.saved).toBeUndefined();
      expect(hotSlot("solid", "draft", 1)?.saved).toBeUndefined();
      throw Error("broken edit");
    })).toThrow("broken edit");
    expect(get().saved).toBeUndefined();
    withHotReload(() => expect(get().saved).toBeUndefined());
  } finally { stop(); }
  expect(get()).toBeUndefined();
});
