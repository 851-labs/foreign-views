import { expect, test } from "bun:test";
import { createTestClock as reactClock } from "@foreign-views/react/testing";
import { createTestClock as solidClock } from "@foreign-views/solid/testing";
import { control, input, pulseApps, snapshot } from "../../../benchmarks/compare-apps";
import { tracks } from "../src/model";

const renderers = await pulseApps();

function mountPair() {
  const sizes = renderers.map(() => [] as number[]);
  const clocks = [reactClock(), solidClock()];
  const apps = renderers.map((r, i) => r.create(packet => sizes[i].push(packet.length), { clock: clocks[i] }));
  apps.forEach(app => app.mount());
  const [react, solid] = apps.map(app => app.tree);
  const ids = apps.map(app => [...app.tree.mounted.keys()]);
  function compare(packets = 1) {
    expect(sizes[0]).toHaveLength(packets);
    expect(sizes[1]).toEqual(sizes[0]);
    expect(snapshot(solid.root)).toStrictEqual(snapshot(react.root));
    apps.forEach(({ tree }, i) => {
      expect([...tree.mounted.keys()]).toEqual(ids[i]);
      expect(tree.changed.size).toBe(0);
    });
    sizes.forEach(list => { list.length = 0; });
  }
  compare();
  function send(label: string, tempo?: number) {
    for (const app of apps) app.dispatch([input(app.tree, label, tempo)]);
    compare();
  }
  function unmount() {
    apps.forEach(app => app.unmount());
    for (const { tree } of apps) expect(tree.mounted.size).toBe(1);
  }
  const get = (label: string) => control(react, label);
  const labels = () => [...react.mounted.values()].filter(n => n.kind === "text").map(n => n.sent.text);
  function advance(ms: number, packets: number) {
    clocks.forEach(clock => clock.advanceBy(ms));
    compare(packets);
  }
  return { apps, compare, get, labels, send, unmount, clocks, advance };
}

test("Pulse matches on window settings, native layout, edits and reset", () => {
  const windows = renderers.map(({ options: { title, ...rest } }) => rest);
  expect(windows[0]).toStrictEqual(windows[1]);
  const { apps, get, labels, send, unmount } = mountPair();
  try {
    const initial = snapshot(apps[0].tree.root);
    expect(get("Tempo").sent.value).toBe(108);
    expect(get("Coral step 1").sent.selected).toBeTrue();
    expect(labels()).toContain("24 active pads");
    send("Coral step 1");
    expect(get("Coral step 1").sent.selected).toBeFalse();
    expect(labels()).toContain("23 active pads");
    send("Mute Mint");
    expect(labels()).toContain("15 active pads");
    expect(get("Mint step 1").sent.selected).toBeTrue();
    expect(get("Mint step 1").parent!.sent.opacity).toBeLessThan(1);
    send("Unmute Mint");
    expect(labels()).toContain("23 active pads");
    send("Tempo", 141.6);
    expect(get("Tempo").sent.value).toBe(142);
    expect(labels()).toContain("142");
    send("Jump to step 5");
    expect(get("Jump to step 5").sent.selected).toBeTrue();
    expect(get("Jump to step 1").sent.selected).toBeFalse();
    send("Gold step 1");
    send("Shift");
    expect(get("Gold step 2").sent.selected).toBeTrue();
    send("Clear");
    expect(labels()).toContain("0 active pads");
    send("Iris step 16");
    expect(labels()).toContain("1 active pad");
    send("Mute Coral");
    send("Reset");
    expect(snapshot(apps[0].tree.root)).toStrictEqual(initial);
  } finally { unmount(); }
});

test("Pulse edits every pad and jumps to every column without remounting", () => {
  const { send, get, labels, unmount } = mountPair();
  try {
    send("Clear");
    let count = 0;
    for (const { name, color } of tracks) {
      for (let step = 1; step <= 16; step++) {
        const label = name + " step " + step;
        send(label);
        expect(get(label).sent).toMatchObject({ selected: true, background: color });
        count++;
        expect(labels()).toContain(count === 1 ? "1 active pad" : count + " active pads");
      }
    }
    for (let i = 1; i <= 16; i++) {
      const step = 1 + i % 16;
      send("Jump to step " + step);
      for (const { name } of tracks) {
        expect(get(name + " step " + i).sent.border).toBeUndefined();
        expect(get(name + " step " + step).sent.border).toBeDefined();
      }
    }
  } finally { unmount(); }
});

test("Pulse batches continuous edits before a press and skips unchanged values", () => {
  const { apps, compare, get, labels, unmount } = mountPair();
  try {
    for (const { tree, dispatch } of apps) {
      dispatch([input(tree, "Tempo", 120), input(tree, "Tempo", 148), input(tree, "Clear")]);
    }
    compare(2);
    expect(get("Tempo").sent.value).toBe(148);
    expect(labels()).toContain("0 active pads");
    for (const { tree, dispatch } of apps) {
      dispatch([input(tree, "Tempo", 148), input(tree, "Clear")]);
    }
    compare(0);
  } finally { unmount(); }
});

test("Pulse at 120 BPM wraps exactly at 125 ms, pauses and cancels a live interval on unmount", () => {
  const { clocks, get, send, unmount, advance } = mountPair();
  const at = (step: number) => expect(get("Jump to step " + step).sent.selected).toBeTrue();
  const timers = (count: number) => clocks.forEach(clock => expect(clock.pending).toBe(count));
  try {
    send("Tempo", 120);
    send("Jump to step 16");
    send("Play");
    timers(1);
    advance(124, 0);
    at(16);
    advance(1, 1);
    at(1);
    send("Pause");
    timers(0);
    advance(10_000, 0);
    at(1);

    send("Play");
    advance(625, 5);
    at(6);
    advance(100, 0);
    send("Tempo", 60);
    timers(1);
    advance(249, 0);
    at(6);
    advance(1, 1);
    at(7);
    send("Reset");
    timers(0);
    at(1);
    send("Play");
    timers(1);
  } finally { unmount(); }
  timers(0);
});
