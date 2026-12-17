import { expect, test } from "bun:test";
import { segments } from "@foreign-views/appkit";
import { mount } from "@foreign-views/appkit/testing";
import { changes } from "../../../packages/core/src/inspect/changes";
import App from "../src/App";
import { TidePlot } from "../src/foreign-views.generated";
import { harbors, height, risingAt, samples, time, turns } from "../src/model";

test("each fictional harbor has four turns and a complete 24-hour series", () => {
  for (const i of harbors.keys()) {
    const day = samples(i);
    expect(day).toHaveLength(97);
    expect(day[0].height).toBe(day[96].height);
    expect(day.every(({height,minute}, index) => height >= 0 && height <= 3.25 && minute === index*15)).toBe(true);
    expect(turns(day).map(t => t.high)).toEqual([true,false,true,false]);
  }
  expect(time(1440)).toBe("24:00");
  expect(height(0.3048, true)).toBe("1.00");
});

test("chart drags update only the readout and a stale selection cannot change harbors", () => {
  const app = mount(App());
  try {
    const plot = app.nodes("native").find(n => n.props.nativeType === TidePlot.name)!;
    const units = app.nodes("native").find(n => n.props.nativeType === segments.name)!;
    const original = app.nodes().map(n => n.id);
    const config = () => JSON.parse(plot.sent.nativeConfig as string);
    expect(config().samples).toEqual(samples(0));
    const { revision, samples: day } = config();
    const select = (i: number) => app.send(plot, "native", JSON.stringify({
      name: "onSelect", value: { sample: day[i], rising: risingAt(day, i) },
    }), revision);

    for (let i = 0; i < day.length; i++) {
      select(i);
      expect(app.labels()).toContain(height(day[i].height, false) + " m");
      const packet = app.packets.at(-1)!;
      expect(packet.byteLength).toBeLessThan(125);
      expect(changes(packet).every(c => c.op === "patch" && c.id !== plot.id)).toBe(true);
    }

    app.send("Low tide at 08:45", "press");
    app.send(units, "native", '{"name":"onChange","value":1}');
    expect(app.labels()).toContain("2.11 ft");
    app.send("Driftwood Bay", "press");
    expect(config().samples).toEqual(samples(1));
    expect(config().feet).toBe(true);
    expect(config().startMinute).toBe(525);
    const n = app.commits.length;
    select(3);
    expect(app.commits).toHaveLength(n);
    app.send("High tide at 14:00", "press");
    expect(config().startMinute).toBe(840);
    expect(app.labels()).toContain("High tide  ·  14:00");
    expect(app.nodes().map(n => n.id)).toEqual(original);
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});
