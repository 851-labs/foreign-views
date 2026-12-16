import { expect, test } from "bun:test";
import { EventID } from "@foreign-views/core";
import { createElement } from "react";
import Relay from "../apps/relay/App";
import { coordinates, initialCamera, satellite } from "../apps/relay/simulation";
import { mount } from "./harness";

test("Relay keeps drags native and re-centers a paused camera even on repeated commands", () => {
  const app = mount(createElement(Relay));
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
  const app = mount(createElement(Relay));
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
  const app = mount(createElement(Relay));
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
  const app = mount(createElement(Relay));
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
  const app = mount(createElement(Relay));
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
