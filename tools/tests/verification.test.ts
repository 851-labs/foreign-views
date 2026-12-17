import { expect, spyOn, test } from "bun:test";
import { requireDisplay, testWindowEnv } from "../check/verification";
import { checkWindow } from "../check/window-check";

test("verification stays offscreen unless the caller explicitly requests a visible desktop", () => {
  for (const value of [undefined, "0", "true", "yes"]) {
    const env = { FOREIGN_VIEWS_VISIBLE_TESTS: value, FOREIGN_VIEWS_SNAPSHOT: "stale.png" };
    const child = testWindowEnv({ FOREIGN_VIEWS_OFFSCREEN: "0", CUSTOM: "keep" }, env);
    expect(child.FOREIGN_VIEWS_OFFSCREEN).toBe("1");
    expect(child.FOREIGN_VIEWS_SNAPSHOT).toBe("");
    expect(child.FOREIGN_VIEWS_TRACE).toBe("1");
    expect(child.CUSTOM).toBe("keep");
    expect(() => requireDisplay("Window timing", env)).toThrow(/can take focus/);
  }
});

test("an explicit offscreen session takes precedence over visible test requests", () => {
  const visible = { FOREIGN_VIEWS_VISIBLE_TESTS: "1" };
  expect(testWindowEnv({}, visible).FOREIGN_VIEWS_OFFSCREEN).toBe("0");
  expect(() => requireDisplay("Window timing", visible)).not.toThrow();
  const hidden = { ...visible, FOREIGN_VIEWS_OFFSCREEN: "1" };
  expect(testWindowEnv({}, hidden).FOREIGN_VIEWS_OFFSCREEN).toBe("1");
  expect(() => requireDisplay("Window timing", hidden)).toThrow(/FOREIGN_VIEWS_VISIBLE_TESTS=1/);
});

test("asking for a PNG alone never authorizes a foreground launch", () => {
  const child = testWindowEnv({ FOREIGN_VIEWS_SNAPSHOT: "preview.png" }, {});
  expect(child.FOREIGN_VIEWS_OFFSCREEN).toBe("1");
  expect(child.FOREIGN_VIEWS_SNAPSHOT).toBe("preview.png");
});

test("a window killed before its first commit reports the signal without waiting for startup", async () => {
  const command = [process.execPath, "-e", "process.kill(process.pid, 'SIGTERM')"];
  using log = spyOn(console, "error").mockImplementation(() => {});
  await expect(checkWindow(command, {}, async () => {})).rejects.toThrow(/first native commit.*signal (SIGTERM|15)/);
});
