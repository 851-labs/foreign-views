import { expect, test } from "bun:test";
import { EventID } from "@foreign-views/core";
import { mount } from "@foreign-views/react/testing";
import Relay from "../src/App";
import { SignalFeed } from "../src/feed";
import { createCatalog, coordinates, filtered, initialCamera, particleBuffer, satellite, series } from "../src/simulation";
import { world } from "../src/world";

test("Relay keeps drags native and re-centers a paused camera even on repeated commands", () => {
  const app = mount(<Relay />);
  try {
    const earth = app.nodes("metal")[0];
    const params = () => earth.props.uniforms as readonly number[];
    const { particles, pixels } = earth.props;
    expect(earth.props.orbitOffset).toBe(5);
    expect(earth.props.wantsDrag).toBeFalsy();
    expect(earth.props.wantsDragEnd).toBeFalsy();
    const commits = app.commits.length;
    app.send(earth,"dragStart",0.2,0.3);
    app.send(earth,"drag",0.6,0.9);
    app.send(earth,"dragEnd",0.6,0.9);
    expect(app.commits).toHaveLength(commits);

    app.send("Zoom in","press");
    app.send("Toggle grid","press");
    app.send("Lyra-001","press");
    app.send("Pause simulation","press");
    app.send(earth,"stats",0,600);
    expect(earth.props.interactionReset).toBe(0);
    expect(params()[4]).toBe(1);
    expect(params()[7]).toBe(0);
    expect(params()[8]).toBeCloseTo(1.15);

    const target = coordinates(satellite(1),600);
    app.send("Center on satellite","press");
    expect(earth.props.interactionReset).toBe(1);
    expect(params()[5]).toBeCloseTo(target.yaw);
    expect(params()[6]).toBeCloseTo(target.pitch);
    expect(params()[8]).toBeCloseTo(1.15);
    app.send("Center on satellite","press");
    expect(earth.props.interactionReset).toBe(2);
    expect(app.commits.at(-1)).toMatchObject({commands:1, properties:1});

    app.send("Reset camera","press");
    app.send("Reset camera","press");
    expect(earth.props.interactionReset).toBe(4);
    expect(params()[5]).toBeCloseTo(initialCamera.yaw);
    expect(params()[6]).toBeCloseTo(initialCamera.pitch);
    expect(params()[7]).toBe(0);
    expect(params()[8]).toBe(initialCamera.zoom);
    expect(app.labels()).toContain("12:10:00 SIM");
    expect(earth.props.paused).toBeTrue();
    expect(earth.props.particles).toBe(particles);
    expect(earth.props.pixels).toBe(pixels);
    expect(app.commits.slice(commits).every(c => c.bytes < 4096)).toBeTrue();
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});

test("Relay's speed menu and cycle button share the playback rate while paused", () => {
  const app = mount(<Relay />);
  try {
    const earth = app.nodes("metal")[0];
    app.send("Pause simulation","press");
    expect(app.control("60×").props.selected).toBeTrue();
    app.send("1×","press");
    expect(earth.props.speed).toBe(1);
    expect(app.control("60×").props.selected).toBeFalse();
    expect(app.control("1×").props.selected).toBeTrue();
    app.send("Change simulation speed","press");
    expect(earth.props.speed).toBe(30);
    expect(app.control("30×").props.selected).toBeTrue();
    expect(earth.props.paused).toBeTrue();
    app.send("Play simulation","press");
    expect(earth.props.paused).toBeFalse();
    expect(earth.props.speed).toBe(30);
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});

test("Relay disables zoom at each limit and restores both controls on reset", () => {
  const app = mount(<Relay />);
  try {
    for (let i = 0; i < 8; i++) app.send("Zoom in","press");
    expect(app.labels()).toContain("220%");
    expect(app.control("Zoom in").props.disabled).toBeTrue();
    for (let i = 0; i < 10; i++) app.send("Zoom out","press");
    expect(app.labels()).toContain("70%");
    expect(app.control("Zoom out").props.disabled).toBeTrue();
    app.send("Reset camera","press");
    expect(app.labels()).toContain("100%");
    expect(app.control("Zoom in").props.disabled).toBeFalse();
    expect(app.control("Zoom out").props.disabled).toBeFalse();
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});

test("submitting before the deferred catalog catches up selects the current query", () => {
  const app = mount(<Relay />);
  try {
    const field = app.control("Find satellite");
    const selected = () => (app.nodes("metal")[0].props.uniforms as readonly number[])[4];
    const submit = (text: string) => app.dispatch([
      {id:field.id, event:EventID.text, number:0, text},
      {id:field.id, event:EventID.submit, number:0, text:""},
    ]);
    app.send("Search catalog","press");
    expect(field.props.focusToken).toBe(1);
    submit("Orion-125");
    expect(selected()).toBe(999);
    app.send("Clear search","press");
    expect(field.props.focusToken).toBe(2);
    submit("no match");
    expect(selected()).toBe(999);
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});

test("Relay keeps the chart mounted and accepts only canonical sample indices", () => {
  const app = mount(<Relay />);
  try {
    const chart = app.nodes("web")[0];
    app.send("Power","press");
    app.send(chart,"message","42");
    expect(app.labels()).toContain("13.0m ago");
    const commits = app.commits.length;
    for (const message of ["", " ", "0x10", "2e1", "05", "1.2", "121", "-2"])
      app.send(chart,"message",message);
    expect(app.commits).toHaveLength(commits);
    app.send("20 min","press");
    expect(app.labels()).toContain("39.0m ago");
    expect(JSON.parse(chart.props.payload as string)).toMatchObject({channel:"Power", minutes:60});
    app.send(chart,"message","-1");
    expect(app.labels()).not.toContain("39.0m ago");
    expect(app.nodes("web")[0]).toBe(chart);
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});

test("Relay preserves selection, emits no repeated texture or point data and scales to 10K", () => {
  const app = mount(<Relay />);
  try {
    const earth = app.nodes("metal")[0], web = app.nodes("web")[0];
    const table = app.nodes("list")[0];
    expect(earth.props.pixels).toBe(world.pixels);
    expect(app.commits[0].bytes).toBeGreaterThan(2_097_152);
    expect(earth.props.particles).toHaveLength(4000);
    app.send("10,000 satellites","press");
    expect(earth.props.particles).toHaveLength(40000);
    expect(app.commits.at(-1)!.bytes).toBeLessThan(163000);
    expect(table.children.length).toBeLessThanOrEqual(64);
    app.send(table,"range",9968,64);
    expect(table.props.first).toBe(9936);
    app.send("Orion-1250","press");
    expect(app.labels()).toContain("Orion-1250");
    app.send("Star satellite","press");
    app.send("Change sort","press");
    expect(app.labels()).toContain("430 km");
    app.send("Show starred","press");
    expect(table.children).toHaveLength(1);
    expect(table.children[0].props.selected).toBeTrue();
    app.send("Show all","press");
    const before = app.commits.length;
    app.send(earth,"drag",0.17,0.44);
    expect(app.commits).toHaveLength(before);
    app.send(earth,"stats",60,600);
    expect(app.labels()).toContain("12:10:00 SIM");
    app.send("Power","press");
    expect(JSON.parse(web.props.payload as string).channel).toBe("Power");
    app.send(web,"message","60");
    expect(app.labels()).toContain("10.0m ago");
    app.send("Burst mode","press");
    expect(table.children).toHaveLength(10000);
    expect(app.tree.mounted.size).toBeGreaterThan(60000);
    app.send("Burst mode","press");
    expect(app.tree.mounted.size).toBeLessThan(600);
    app.send("1,000 satellites","press");
    expect(app.labels()).toContain("Atlas-001");
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});

test("simulation uses repeatable circular orbits, sortable IDs, telemetry and an offline map", () => {
  const catalog = createCatalog(10000);
  const atlas = catalog[0], origin = coordinates(atlas,0);
  expect(coordinates(atlas,atlas.period).pitch).toBeCloseTo(origin.pitch, 6);
  expect(atlas.period*atlas.velocity).toBeCloseTo(2*Math.PI*(6371+atlas.altitude),5);
  expect(particleBuffer(catalog)).toHaveLength(40000);
  const byAlt = filtered(catalog, "", "Altitude");
  expect(byAlt[0].altitude).toBeGreaterThan(byAlt[9999].altitude);
  expect(filtered(catalog,"  oRion-1250  ","Name")).toEqual([catalog[9999]]);
  expect(filtered(catalog,"", "Catalog", new Set([1,2]))).toHaveLength(2);
  expect(catalog[0]).toBe(atlas);
  expect(series(3,1800,"Power",20)).toHaveLength(121);
  expect(series(3,1800,"Signal",20).at(-1)).toBe(series(3,1800,"Signal",60).at(-1));
  expect(world.pixels.length).toBe(world.width*world.height);
  const pixel = (x: number, y: number) => world.pixels[Math.floor((.5-y/180)*world.height)*world.width + Math.floor((.5+x/360)*world.width)];
  expect(pixel(15,20)).toBe(255);
  expect(pixel(-150,10)).toBe(0);
});

test("the radio scan notifies subscribers only for changed rows in its batch", () => {
  const feed = new SignalFeed(1000);
  let near=0, far=0;
  const stop = feed.observe(4,() => near++);
  feed.observe(650,() => far++);
  feed.scan(0,512);
  expect(near+far).toBe(0);
  feed.scan(240,512);
  expect(far).toBe(1);
  stop();
  feed.scan(480,1000);
  expect(near).toBeLessThanOrEqual(1);
  expect(far).toBe(2);
});

test("independent observers of one Relay reading release their own subscription", () => {
  const feed = new SignalFeed(2);
  const events: string[] = [];
  const first = feed.observe(0, () => events.push("A"));
  const second = feed.observe(0, () => events.push("B"));
  feed.scanWindow(240);
  first();
  feed.scanWindow(0);
  expect(events).toEqual(["A", "B", "B"]);
  second();
  const last = feed.observe(0, () => events.push("C"));
  first();
  feed.scanWindow(240);
  last();
  feed.scanWindow(0);
  expect(events).toEqual(["A", "B", "B", "C"]);
});
