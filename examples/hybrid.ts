import { launch } from "@foreign-views/core";
import { runWindow, VStack, HStack, Text, Spacer, WebView, Button, Toggle } from "../ui";

let cycles = 3;
let harmonics = true;

// This is the only web content in the example. Bun calculates the path and
// WebKit renders a local SVG. No JavaScript runs inside the page.
function chart() {
  const lines = Array.from({ length: 15 }, (_, line) => {
    const d = Array.from({ length: 501 }, (_, x) => {
      const t = x / 500 * Math.PI * 2;
      const phase = t * cycles + line * 0.095;
      const wave = Math.sin(phase) + (harmonics ? Math.sin(phase * 2.5 + line * 0.2) * 0.36 : 0);
      const y = 109 - wave * 61 * Math.sin(t / 2);
      return (x ? "L" : "M") + x + " " + y.toFixed(2);
    }).join("");
    return `<path d="${d}" stroke="hsl(${179 + line * 8} 100% 72%)" opacity=".8"/>`;
  }).join("");
  return `<style>
    body{margin:0;background:#0b0d1b;color:#bcc0dc;font:11px -apple-system}
    svg{width:100%;height:100%;display:block}
    footer{position:absolute;bottom:13px;left:18px;letter-spacing:2px}
  </style>
  <svg viewBox="0 0 500 218" preserveAspectRatio="none" fill="none" role="img"
       aria-label="${cycles} cycles, harmonics ${harmonics ? "on" : "off"}">
    <defs><pattern id="grid" width="25" height="27.25" patternUnits="userSpaceOnUse">
      <path d="M25 0H0V27.25" stroke="#24233f"/>
    </pattern></defs>
    <rect width="500" height="218" fill="url(#grid)"/>${lines}
  </svg><footer>WEBKIT · SVG</footer>`;
}

export function hybrid() {
  return VStack([
    HStack([
      Text("Waveform", { size: 23, weight: "bold" }),
      Spacer(),
      Text("SwiftUI + WebKit", { secondary: true }),
    ]),
    WebView(chart(), { height: 218, fill: true }),
    HStack([
      Toggle("Harmonics", harmonics, value => harmonics = value),
      Spacer(),
      Button("Fewer cycles", () => cycles = Math.max(1, cycles - 1), { icon: "minus", height: 18 }),
      Text(cycles === 1 ? "1 cycle" : `${cycles} cycles`, { width: 60, digits: true }),
      Button("More cycles", () => cycles = Math.min(9, cycles + 1), { icon: "plus", height: 18, prominent: true }),
    ], { spacing: 10 }),
  ], { spacing: 20, top: 48, bottom: 24, insetX: 24 });
}

// Bun also evaluates the entry on the app worker, where import.meta.main is false.
if (import.meta.path === Bun.main) {
  launch(() => runWindow({ title: "Waveform", width: 548, height: 396, appearance: "dark" }, hybrid));
}
