import { useState } from "react";
import type { WindowOptions } from "@foreign-views/core";
import { Button, HStack, Spacer, Text, Toggle, VStack, WebView } from "@foreign-views/swiftui/react";

export const windowOptions = {
  title: "Waveform", width: 548, height: 396, appearance: "dark",
} satisfies WindowOptions;

// This is the only web content in the app. Bun calculates the path and
// WebKit renders a local SVG. No JavaScript runs inside the page.
function chart(cycles: number, harmonics: boolean) {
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

export default function Waveform() {
  const [cycles, setCycles] = useState(3);
  const [harmonics, setHarmonics] = useState(true);

  return (
    <VStack spacing={20} top={48} bottom={24} insetX={24}>
      <HStack>
        <Text size={23} weight="bold">Waveform</Text>
        <Spacer />
        <Text secondary>SwiftUI + WebKit</Text>
      </HStack>
      <WebView html={chart(cycles, harmonics)} height={218} fill />
      <HStack spacing={10}>
        <Toggle label="Harmonics" value={harmonics} onChange={setHarmonics} />
        <Spacer />
        <Button label="Fewer cycles" icon="minus" height={18}
          onPress={() => setCycles(n => Math.max(1, n - 1))} />
        <Text width={60} digits>{cycles === 1 ? "1 cycle" : `${cycles} cycles`}</Text>
        <Button label="More cycles" icon="plus" height={18} prominent
          onPress={() => setCycles(n => Math.min(9, n + 1))} />
      </HStack>
    </VStack>
  );
}
