import { useState, useEffect } from "react";
import {
  VStack, HStack, ZStack, Text, TextField, Button, Slider,
  Toggle, Symbol, Spacer, MeshGradient, type Wave,
} from "glasswave";

export const windowOptions = { title: "Glasswave", width: 460, height: 520, appearance: "light" } as const;

const points: [Wave, Wave][] = [
  [0, 0], [0.5, 0], [1, 0],
  [0, 0.5], [
    { base: 0.5, amplitude: -0.16, frequency: 0.46, phase: Math.PI / 2 },
    { base: 0.5, amplitude: 0.15, frequency: 0.55 },
  ], [1, 0.5],
  [0, 1], [0.5, 1], [1, 1],
];
const cool = [0x6042ff, 0x008aff, 0x00c2b7, 0xcf23da, 0xff2e55, 0x00bddd, 0x007aff, 0x00c69a, 0xff8420];
const warm = [0xff831d, 0xff2e55, 0xba28dc, 0xff2e45, 0xffdb00, 0x5856f5, 0xbf29dc, 0xff891f, 0xff2d55];

function Counter() {
  const [count, setCount] = useState(0);
  return <HStack spacing={10}>
    <Button label="Decrease" icon="minus" width={26} height={12} onPress={() => setCount(n => n - 1)} />
    <Text size={44} weight="bold" rounded digits numeric singleLine width={110} height={68} glass={22}>{count}</Text>
    <Button label="Increase" icon="plus" prominent large width={22} height={20} onPress={() => setCount(n => n + 1)} />
  </HStack>;
}

function Clock() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  return <Text size={10} weight="medium" digits insetX={12} height={25} glass="capsule">
    Bun event loop alive · tick {tick.toLocaleString("en-US")}
  </Text>;
}

export default function Glasswave() {
  const [name, setName] = useState("");
  const [greeting, setGreeting] = useState("");
  const [bounce, setBounce] = useState(0);
  const [sunset, setSunset] = useState(false);
  const [level, setLevel] = useState(0.33);
  function greet() {
    setGreeting(name.trim() ? `Hello, ${name.trim()}!` : "Hello from Bun!");
    setBounce(v => v + 1);
  }
  return <ZStack>
    <MeshGradient columns={3} points={points} colors={cool} />
    <MeshGradient columns={3} points={points} colors={warm} opacity={sunset ? 1 : 0} fade={0.55} />
    <VStack align="leading" spacing={16} insetX={22} top={64} bottom={32}>
      <VStack fill height={82} glass={28}>
        <VStack align="leading" spacing={4}>
          <Text size={22} weight="bold">Liquid Glass from Bun</Text>
          <Text secondary>React → bun:ffi → SwiftUI</Text>
        </VStack>
      </VStack>
      <HStack spacing={9} insetX={16} height={40} glass="capsule">
        <Symbol icon="person.fill" secondary />
        <TextField label="Your name" value={name} onChange={s => { setName(s); setGreeting(""); }} onSubmit={greet} />
      </HStack>
      <Counter />
      <HStack spacing={10} height={28} transition>
        <Button label="Say hello" icon="sparkles" width={19} height={16} bounce={bounce} onPress={greet} />
        {greeting && <Text singleLine insetX={12} height={28} glass="capsule" transition>{greeting}</Text>}
      </HStack>
      <VStack align="leading" spacing={10} insetX={16} height={84} glass={24}>
        <Toggle label="Sunset backdrop" value={sunset} onChange={setSunset} />
        <HStack spacing={10}>
          <Symbol icon="speaker.wave.2.fill" width={18} />
          <Slider label="Demo volume" value={level} onChange={setLevel} />
          <Text digits width={44}>{Math.round(level * 100)}%</Text>
        </HStack>
      </VStack>
      <Spacer />
      <Clock />
    </VStack>
  </ZStack>;
}
