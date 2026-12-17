import { expect, test } from "bun:test";
import { mount } from "@foreign-views/react/testing";
import Waveform from "../src/App";

test("native controls update just the hybrid chart and its label", () => {
  const app = mount(<Waveform />);
  try {
    const [web] = app.nodes("web");
    expect(web.sent.html).toContain("3 cycles, harmonics on");
    expect(web.sent.interactive).toBeUndefined();
    app.send("Harmonics", "toggle", false);
    expect(web.sent.html).toContain("3 cycles, harmonics off");
    expect(app.commits.at(-1)).toMatchObject({ commands: 1, properties: 1 });
    app.send("More cycles", "press");
    expect(app.nodes("web")).toHaveLength(1);
    expect(app.nodes("web")[0]).toBe(web);
    expect(web.sent.html).toContain("4 cycles, harmonics off");
    expect(app.labels()).toContain("4 cycles");
    expect(app.commits.at(-1)).toMatchObject({ commands: 2, properties: 2 });
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});

test("Waveform clamps the cycle count and starts fresh on remount", () => {
  const app = mount(<Waveform />);
  try {
    for (let i = 0; i < 3; i++) app.send("Fewer cycles", "press");
    expect(app.labels()).toContain("1 cycle");
    for (let i = 0; i < 9; i++) app.send("More cycles", "press");
    expect(app.labels()).toContain("9 cycles");
    app.send("Harmonics", "toggle", false);
    app.render(<Waveform key="fresh" />);
    expect(app.nodes("web")[0].sent.html).toContain("3 cycles, harmonics on");
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});
