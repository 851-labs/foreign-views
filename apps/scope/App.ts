import {
  column, createHotState, row, NSDivider, NSImageView, NSSegmentedControl, NSSpacer, NSSplitView, NSTableView,
  NSTextField, type WindowOptions,
} from "@foreign-views/appkit";
import { Button, HStack, Slider, Spacer, Symbol, Text, Toggle, VStack } from "@foreign-views/swiftui";
import { MetalView } from "@foreign-views/metal";
import shader from "./knot.metal" with { type: "text" };
import { knots, colors, startWidth, strands, parameters } from "./model";
import { GridInkView, PlaybackRateView, requiredViews } from "./foreign-views.generated";

export const windowOptions: WindowOptions = {
  title: "Scope", width: 1120, height: 755, minWidth: 820, minHeight: 552,
  background: 0x191a22, appearance: "dark", trafficLights: "inset",
  requires: requiredViews,
};

const accent = 0x83e8f0;
const panel = 0x202128;
const heading = { weight: "semibold", size: 11, secondary: true, tracking: 1 } as const;

export default function App() {
  const state = createHotState("scope/controls", {
    preset: String(knots[0][0]), width: startWidth, palette: 0, grid: true, gridRGB: 0xaad3ff,
    speed: 1, paused: false,
  }).value;
  let preset = Math.max(0, knots.findIndex(k => k[0] === state.preset));
  if (!colors[state.palette]) state.palette = 0;
  const [title, p, q] = knots[preset];
  const name = new Text(title, { weight: "semibold", size: 16 });
  const ratioText = new Text(p + " : " + q, { size: 12, mono: true, color: accent });
  const ratio = ratioText.modifier({ insetX: 9, top: 4, bottom: 4 }).background(0x253e49, 8);
  const readout = new Text(Math.round(state.width * 100) + "%", { size: 12, mono: true, color: accent });
  const status = new NSTextField({ text: "Drag to rotate", size: 12, secondary: true });
  const uniforms = () => parameters(preset, state.width, state.palette, state.grid, state.gridRGB);
  const update = () => surface.set({ uniforms: uniforms() });
  const surface = new MetalView({
    fill: true, grow: true, shader, particles: strands(), uniforms: uniforms(),
    speed: state.speed, paused: state.paused,
    orbitOffset: 5, fps: 60, accessible: "Interactive torus knot",
    onDragEnd() { status.stringValue = "View rotated"; },
    onCapture(file) { if (file) status.stringValue = "Saved " + file; },
    onError(error) { if (error) status.set({ text: error, color: 0xff7474, layout: { help: error } }); },
  });
  const table = new NSTableView({
    columns: [{ title: "Shape", width: 154, bold: true }, { title: "Ratio", width: 76, mono: true, secondary: true }],
    rows: knots.map(([label, p, q]) => ({ id: label, cells: [label, p + " : " + q] })),
    selection: title, selectFirst: true, header: false, alternating: false,
    rowHeight: 27, layout: { grow: true, minHeight: 120, accessible: "Knot presets" },
    onSelect(label) {
      const next = knots.findIndex(k => k[0] === label);
      if (next < 0) return;
      preset = next;
      const [title, p, q] = knots[preset];
      state.preset = title;
      table.set({ selection: title });
      name.setText(title);
      ratioText.setText(p + " : " + q);
      update();
    },
  });
  const play = new Button({
    label: state.paused ? "Play" : "Pause", icon: state.paused ? "play.fill" : "pause.fill", variant: "glass", shortcut: "space", large: true, help: "Play or pause (Space)",
    onPress() {
      const paused = !state.paused;
      state.paused = paused;
      surface.set({ paused });
      play.set({ label: paused ? "Play" : "Pause", icon: paused ? "play.fill" : "pause.fill" });
    },
  });
  const multiplier = new Text(state.speed + "×", { size: 13, digits: true });
  const rate = new PlaybackRateView({
    speed: state.speed, onRate(value) {
      const speed = Math.round(value * 100) / 100;
      state.speed = speed;
      rate.set({ speed });
      surface.set({ speed });
      multiplier.setText(speed + "×");
    },
  }, { label: multiplier, heading: new Text("Playback speed", { weight: "semibold", size: 13 }) });
  const controls = new HStack([
    name, ratio, new Spacer(), rate, play,
    new Button({ label: "Center", variant: "glass", large: true, icon: "scope", shortcut: "cmd+0", onPress() {
      surface.center();
      status.stringValue = "Drag to rotate";
    } }),
    new Button({ label: "Save PNG", variant: "glass", large: true, icon: "square.and.arrow.up", shortcut: "cmd+shift+s", onPress: () => surface.savePNG() }),
  ], { spacing: 12, insetX: 18, height: 56, fill: true });
  const scrub = new Slider({
    label: "Ribbon width", min: 0.1, max: 1, tint: accent, value: state.width, fill: true,
    onChange(value) {
      state.width = value;
      scrub.set({ value });
      readout.setText(Math.round(value * 100) + "%");
      update();
    },
  });
  // A real NSSegmentedControl inside a hosted SwiftUI subtree.
  const ink = new NSSegmentedControl({
    labels: colors, selected: state.palette, layout: { accessible: "Palette" },
    onChange(i) { state.palette = i; ink.set({ selected: i }); update(); },
  });
  const gridButton = new Toggle({
    label: "Grid", value: state.grid, tint: accent,
    onChange(value) { state.grid = value; gridButton.set({ value }); update(); },
  });
  const well = new GridInkView({
    rgb: state.gridRGB, layout: { width: 27, height: 24, help: "Grid color" },
    onColor(rgb) {
      state.gridRGB = rgb;
      well.set({ rgb });
      state.grid = true;
      gridButton.set({ value: true });
      update();
    },
  });
  const settings = new VStack([
    new Text("PALETTE", heading), ink,
    new HStack([new Text("Ribbon width"), new Spacer(), readout], { fill: true, top: 5 }),
    scrub,
    new HStack([new Symbol({ icon: "square.grid.3x3", color: accent }), gridButton, new Spacer(), well], { spacing: 8 }),
  ], { fill: true, align: "leading", spacing: 11, insetX: 19, height: 197 });
  const side = column([
    row([new NSSpacer({ width: 74, grow: false }), new NSImageView({ icon: "waveform.path", color: accent, size: 20 }),
      new NSTextField({ text: "Scope", weight: "bold", size: 16 }), new NSSpacer()],
    { spacing: 10, layout: { height: 56 } }),
    new NSDivider(),
    row([new NSTextField({ text: "TORUS KNOTS", size: 11, weight: "semibold", secondary: true }), new NSSpacer()],
      { horizontalInset: 17, layout: { height: 36 } }),
    table, new NSDivider(), settings,
  ], { background: panel, layout: { minWidth: 246, maxWidth: 365 } });
  const scene = column([controls, new NSDivider(), surface, new NSDivider(),
    row([new NSImageView({ icon: "move.3d", size: 13, color: accent }), status, new NSSpacer(),
      new NSTextField({ text: "19 strands", mono: true, size: 11, secondary: true })],
    { horizontalInset: 18, spacing: 8, layout: { height: 34 } }),
  ], { layout: { minWidth: 542 } });
  return new NSSplitView([side, scene], { position: 272, layout: { grow: true, fill: true } });
}
