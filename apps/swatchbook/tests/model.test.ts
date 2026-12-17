import { expect, test } from "bun:test";
import { change, channels, hex, rotate, value, type Input } from "../src/panels/model";

test("preserve leading zeros and the chosen endpoint across renderer switches", () => {
  const state: Input = { hue: 174, saturation: 37, brightness: 58, title: "End", rgb: 0x00b58c };
  expect(hex(state)).toBe("#00B58C");
  expect(rotate(state).layout.accessible).toBe("Rotate End hue 30°, #00B58C");
  expect(channels.map(c => value(state, c))).toEqual(["174°", "37%", "58%"]);
  expect(change("saturation", 93.8)).toEqual({ channel: "saturation", value: 94 });
  expect(change("brightness", -12)).toEqual({ channel: "brightness", value: 0 });
  expect(change("hue", 359.9)).toEqual({ channel: "hue", value: 359 });
});
