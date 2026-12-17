import { expect, test } from "bun:test";
import { mount } from "@foreign-views/react/testing";
import Lumen from "../src/App";
import { looks, readPoint } from "../src/model";

test("Lumen connects its native inspector, Metal uniforms and web editor in both directions", () => {
  const app = mount(<Lumen />);
  try {
    const canvas = app.nodes("metal")[0], page = app.nodes("web")[0];
    const params = () => canvas.props.uniforms as Float32Array;
    const curve = () => JSON.parse(page.props.payload as string).curve;
    expect(page.props.interactive).toBeTrue();
    expect(canvas.props.shader).toContain("fvFragment");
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

test("Lumen drags need no React commit and Center preserves the paused scene", () => {
  const app = mount(<Lumen />);
  try {
    const canvas = app.nodes("metal")[0];
    expect(canvas.props.shader).toContain("f.pointer");
    expect(canvas.props.wantsDrag).toBeUndefined();
    expect(canvas.props.wantsDragEnd).toBeUndefined();
    expect(app.control("Pause").props.shortcut).toBe("space");
    app.send("Pause", "press");
    app.send("Glow", "slider", 0.25);
    app.send(app.nodes("web")[0], "message", "2,0.875");
    const { uniforms, reset, interactionReset } = canvas.props;
    const commits = app.commits.length;
    app.send(canvas, "dragStart", 0.5, 0.5);
    for (let i = 1; i <= 120; i++) app.send(canvas, "drag", i / 120, 0.7);
    app.send(canvas, "dragEnd", 1, 0.7);
    expect(app.commits).toHaveLength(commits);
    expect(app.control("Center artwork").props.shortcut).toBe("cmd+0");
    app.send("Center artwork", "press");
    expect(app.commits.at(-1)).toMatchObject({ commands: 1, properties: 1 });
    expect(canvas.props.interactionReset).toBe(Number(interactionReset) + 1);
    expect(canvas.props.paused).toBeTrue();
    expect(canvas.props.reset).toBe(reset);
    expect(canvas.props.uniforms).toBe(uniforms);
    expect((uniforms as Float32Array)[3]).toBe(0.25);
    expect((uniforms as Float32Array)[9]).toBe(0.875);
    app.send("Next composition", "press");
    expect(canvas.props.reset).toBe(Number(reset) + 1);
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});
