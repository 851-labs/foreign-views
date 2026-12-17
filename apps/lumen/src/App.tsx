import { useEffect, useMemo, useState } from "react";
import { MetalView } from "@foreign-views/metal/react";
import {
  Action, Button, Divider, HStack, LinearGradient, Slider, Spacer, Symbol, Text, VStack, WebView, ZStack,
} from "@foreign-views/swiftui/react";
import { looks, palettes, readPoint, uniforms } from "./model";
import shader from "./silk.metal" with { type: "text" };
import editor from "./curve.html" with { type: "text" };

export const windowOptions = {
  title: "Lumen", width: 1110, height: 736, minWidth: 900, minHeight: 665,
  appearance: "dark", background: 0x0e0d12,
} as const;
const soft = 0xa7a6b1, paper = 0xf6f5fa;
const percent = (v: number) => Math.round(v * 100) + "%";

function Parameter({ label, value, onChange, speed = false, tint }: {
  label: string; value: number; onChange: (next: number) => void; speed?: boolean; tint: number;
}) {
  return <VStack spacing={5}>
    <HStack>
      <Text weight="medium" color={paper}>{label}</Text>
      <Spacer />
      <Text size={12} mono color={soft}>{speed ? value.toFixed(1) + "×" : percent(value)}</Text>
    </HStack>
    <Slider label={label} value={value} onChange={onChange} tint={tint} min={speed ? 0.1 : 0} max={speed ? 2 : 1} />
  </VStack>;
}

function PalettePicker({ current, pick }: {current: number; pick: (index: number) => void}) {
  return <VStack spacing={12}>
    <HStack>
      <Text weight="medium">Palette</Text><Spacer />
      <Text size={12} color={soft}>{palettes[current].name}</Text>
    </HStack>
    <HStack spacing={9}>
      {palettes.map(({name, colors}, i) =>
        <Action key={name} label={name} help={name} fill onPress={() => pick(i)}
          border={current === i ? paper : 0x313137} radius={11} height={40} insetX={4} selected={current === i}>
          <ZStack>
            <LinearGradient colors={colors} height={32} radius={8} />
            {current === i && <Symbol icon="checkmark.circle.fill" symbolSize={15} color={0xffffff} />}
          </ZStack>
        </Action>)}
    </HStack>
  </VStack>;
}

export default function Lumen() {
  const [mode, setMode] = useState(0);
  const [look, setLook] = useState(looks[0]);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [seed, setSeed] = useState(0);
  const [capture, setCapture] = useState(0);
  const [reset, setReset] = useState(0);
  const [interactionReset, recenter] = useState(0);
  const [fps, setFPS] = useState(0);
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const palette = palettes[look.palette];
  const accent = palette.colors[2];
  // Preserve the existing scene layout. The live focus comes from FVFrame.pointer.
  const scene = useMemo(() => uniforms(mode, look, { x: 0.5, y: 0.5 }, seed), [mode, look, seed]);
  const curve = useMemo(() => JSON.stringify({
    curve: look.curve, colors: palette.colors.map(c => "#" + c.toString(16).padStart(6, "0")),
  }), [look.curve, palette]);

  useEffect(() => {
    if (!saved) return;
    const timeout = setTimeout(() => setSaved(""), 3600);
    return () => clearTimeout(timeout);
  }, [saved]);

  function choose(next: number) {
    const index = (next + looks.length) % looks.length;
    setMode(index);
    setLook(looks[index]);
    setSpeed(1);
    setSeed(0);
    setReset(n => n+1);
  }
  function vary() {
    const random = () => .15 + Math.random() * .76;
    setLook(v => ({ ...v, bend: random(), detail: random(), glow: random(), curve: v.curve.map(random) }));
    setSeed(Math.random() * 50);
  }
  function editPoint(message: string) {
    const point = readPoint(message);
    if (!point) return;
    setLook(v => ({ ...v, curve: v.curve.map((y,i) => i === point[0] ? point[1] : y) }));
  }

  return <HStack spacing={0}>
    <ZStack fill grow>
      <MetalView fill grow shader={shader} uniforms={scene} accessible="Drag the artwork to reposition it"
        paused={paused} speed={speed} reset={reset} interactionReset={interactionReset} capture={capture}
        onCapture={setSaved} onError={setError} onStats={v => setFPS(Math.round(v))} />
      <VStack fill grow spacing={14} top={19} bottom={26} insetX={24}>
        <HStack spacing={8}>
          <Symbol icon="camera.aperture" symbolSize={17} leading={65} />
          <Text size={12} tracking={2.6} weight="bold">LUMEN</Text>
          <Spacer />
          <Text mono size={11} opacity={0.75}>{paused ? "PAUSED" : fps ? fps + " FPS" : ""}</Text>
        </HStack>
        {error && <Text size={11} mono selectable insetX={16} top={12} bottom={12} background={0x491d31} radius={10}>{error}</Text>}
        <Spacer />
        {saved && <Text glass="capsule" height={32} insetX={16}>Saved {saved}</Text>}
        <HStack spacing={8} height={54} insetX={10} glass="capsule">
          <Action label={paused ? "Play" : "Pause"} shortcut="space" help={paused ? "Play (Space)" : "Pause (Space)"}
            onPress={() => setPaused(p => !p)}
            background={paper} color={0x15151b} width={36} height={36} radius={18}>
            <Symbol icon={paused ? "play.fill" : "pause.fill"} symbolSize={14} />
          </Action>
          <Divider vertical height={21} insetX={4} />
          <Button label="Previous composition" icon="chevron.left" variant="plain" width={23} height={30} onPress={() => choose(mode-1)} />
          <Text weight="semibold" size={14} width={105}>{look.name}</Text>
          <Button label="Next composition" icon="chevron.right" variant="plain" width={23} height={30} onPress={() => choose(mode+1)} />
          <Divider vertical height={21} insetX={4} />
          <Button label="Center artwork" icon="scope" variant="plain" width={30} height={30}
            shortcut="cmd+0" help="Center artwork (⌘0)" onPress={() => recenter(n => n+1)} />
          <Button label="Randomize" icon="shuffle" variant="plain" width={34} height={30} onPress={vary} />
        </HStack>
      </VStack>
    </ZStack>
    <VStack width={308} grow background={0x19191e} insetX={23} top={23} bottom={22} spacing={19}>
      <HStack spacing={9}>
        <Text size={18} weight="semibold" singleLine>Adjustments</Text>
        <Spacer />
        <Action label="Reset" onPress={() => choose(mode)} spacing={4} color={soft} height={24}>
          <Symbol icon="arrow.counterclockwise" symbolSize={11} />
          <Text size={12}>Reset</Text>
        </Action>
      </HStack>
      <Divider />
      <PalettePicker current={look.palette} pick={palette => setLook(v => ({...v, palette}))} />
      <Parameter label="Bend" value={look.bend} tint={accent} onChange={bend => setLook(v => ({ ...v, bend }))} />
      <Parameter label="Filaments" value={look.detail} tint={accent} onChange={detail => setLook(v => ({ ...v, detail }))} />
      <Parameter label="Glow" value={look.glow} tint={accent} onChange={glow => setLook(v => ({ ...v, glow }))} />
      <Parameter label="Speed" speed value={speed} tint={accent} onChange={setSpeed} />
      <Divider />
      <VStack spacing={10} align="leading">
        <HStack>
          <Text weight="medium">Flow curve</Text><Spacer />
          <Button label="Reset curve" icon="arrow.counterclockwise" variant="plain" color={soft}
            onPress={() => setLook(v => ({...v, curve: looks[mode].curve}))} />
        </HStack>
        <WebView height={124} radius={12} border={0x37373f} html={editor} interactive onMessage={editPoint} payload={curve} />
        <Text size={11} color={soft}>Drag points or artwork, even while paused.</Text>
      </VStack>
      <Spacer />
      <Action label="Export PNG" shortcut="cmd+shift+s" help="Export PNG (⇧⌘S)"
        fill height={42} radius={21} background={paper} color={0x141419}
        spacing={8} onPress={() => setCapture(n => n+1)}>
        <Symbol icon="square.and.arrow.down" symbolSize={14} />
        <Text weight="semibold">Export PNG</Text>
      </Action>
    </VStack>
  </HStack>;
}
