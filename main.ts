import {
  runWindow, VStack, HStack, ZStack, Text, TextField, Button, Slider,
  Toggle, Symbol, Spacer, MeshGradient, type Mesh,
} from "./ui";

// All application state, including both sides of every binding, lives in Bun.
let count = 0, level = 0.33, tick = 0, sparkle = 0;
let name = "", greeting = "", sunset = false;

function greet() {
  greeting = name.trim() ? `Hello, ${name.trim()}!` : "Hello from Bun!";
  sparkle++;
}

const points: Mesh["points"] = [
  [0, 0], [0.5, 0], [1, 0],
  [0, 0.5], [
    { base: 0.5, amplitude: -0.16, frequency: 0.46, phase: Math.PI / 2 },
    { base: 0.5, amplitude: 0.15, frequency: 0.55 },
  ], [1, 0.5],
  [0, 1], [0.5, 1], [1, 1],
];
const cool = [0x6042ff, 0x008aff, 0x00c2b7, 0xcf23da, 0xff2e55, 0x00bddd, 0x007aff, 0x00c69a, 0xff8420];
const warm = [0xff831d, 0xff2e55, 0xba28dc, 0xff2e45, 0xffdb00, 0x5856f5, 0xbf29dc, 0xff891f, 0xff2d55];

function counter() {
  return HStack([
    Button("Decrease", () => count--, { icon: "minus", width: 26, height: 12 }),
    Text(String(count), {
      size: 44, weight: "bold", rounded: true, digits: true, numeric: true,
      singleLine: true, width: 110, height: 68, glass: 22,
    }),
    Button("Increase", () => count++, {
      icon: "plus", prominent: true, large: true, width: 22, height: 20,
    }),
  ], { spacing: 10 });
}

function controls() {
  return VStack([
    Toggle("Sunset backdrop", sunset, on => sunset = on),
    HStack([
      Symbol("speaker.wave.2.fill", { width: 18 }),
      Slider("Demo volume", level, value => level = value),
      Text(Math.round(level * 100) + "%", { digits: true, width: 44 }),
    ], { spacing: 10 }),
  ], { align: "leading", spacing: 10, insetX: 16, height: 84, glass: 24 });
}

export function screen() {
  return ZStack([
    MeshGradient({ columns: 3, points, colors: cool }),
    MeshGradient({ columns: 3, points, colors: warm }, { opacity: sunset ? 1 : 0, fade: 0.55 }),
    VStack([
      VStack([
        Text("Liquid Glass from Bun", { size: 22, weight: "bold" }),
        Text("bun:ffi → SwiftUI .glassEffect()", { secondary: true }),
      ], { align: "leading", spacing: 4, fill: true, height: 82, glass: 28 }),
      HStack([
        Symbol("person.fill", { secondary: true }),
        TextField("Your name", name, text => { name = text; greeting = ""; }, greet),
      ], { spacing: 9, insetX: 16, height: 40, glass: "capsule" }),
      counter(),
      HStack([
        Button("Say hello", greet, { icon: "sparkles", bounce: sparkle, width: 19, height: 16 }),
        !!greeting && Text(greeting, {
          singleLine: true, insetX: 12, height: 28, glass: "capsule", transition: true,
        }),
      ], { spacing: 10, height: 28 }),
      controls(),
      Spacer(),
      Text(`Bun event loop alive · tick ${tick.toLocaleString("en-US")}`, {
        size: 10, weight: "medium", digits: true, insetX: 12, height: 25, glass: "capsule",
      }),
    ], { align: "leading", spacing: 16, insetX: 22, top: 64, bottom: 32 }),
  ]);
}

if (import.meta.main) {
  const app = runWindow({ title: "Glasswave", width: 460, height: 520, appearance: "light" }, screen);
  setInterval(() => { tick++; app.refresh(); }, 1000);
}
