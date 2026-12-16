import { expect, test } from "bun:test";
import { mount } from "./harness";
import Lumen from "../apps/lumen/App";
import { looks, readPoint } from "../apps/lumen/model";
import Relay from "../apps/relay/App";
import { createCatalog, coordinates, filtered, particleBuffer, series } from "../apps/relay/simulation";
import { SignalFeed } from "../apps/relay/feed";
import { world } from "../apps/relay/world";

test("Lumen connects its native inspector, Metal uniforms and web editor in both directions", () => {
  const app = mount(<Lumen />);
  try {
    const canvas = app.nodes("metal")[0], page = app.nodes("web")[0];
    const params = () => canvas.props.uniforms as Float32Array;
    const curve = () => JSON.parse(page.props.payload as string).curve;
    expect(page.props.interactive).toBeTrue();
    expect(canvas.props.shader).toContain("gwFragment");
    expect(page.props.html).toContain("Ribbon envelope");
    app.send("Pause","press");
    expect(canvas.props.paused).toBeTrue();
    app.send(page,"message","2,0.875");
    expect(params()[9]).toBe(0.875);
    expect(curve()[2]).toBe(0.875);
    expect(app.commits.at(-1)).toMatchObject({commands:2, properties:2});
    app.send("Glow","slider",0.25);
    expect(params()[3]).toBe(0.25);
    const before = app.commits.length;
    app.send(canvas,"drag",0.25,0.75);
    expect([...params().slice(4,6)]).toEqual([.5,.5]);
    expect(app.commits).toHaveLength(before);
    app.send("Next composition","press");
    expect(curve()).toEqual(looks[1].curve);
    expect(app.labels()).toContain("Corona");
    expect(app.nodes("web")[0]).toBe(page);
    expect(app.nodes("metal")[0]).toBe(canvas);
    app.send("Export PNG","press");
    expect(app.commits.at(-1)).toMatchObject({commands:1,properties:1});
    app.send(canvas,"capture","Art.png");
    expect(app.labels()).toContain("Saved Art.png");
    app.send(canvas,"error","Simulated shader failure");
    expect(app.labels()).toContain("Simulated shader failure");
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});

test("untrusted curve data cannot escape the five-point range", () => {
  for (const value of ["","1,","-1,0.5","5,0.5","1.1,0.2","2,Infinity","2,NaN","3,1,1","1,abc"])
    expect(readPoint(value)).toBeNull();
  expect(readPoint("1,2")).toEqual([1,1]);
  expect(readPoint("2,-0.5")).toEqual([2,0]);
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
