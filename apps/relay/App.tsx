import { useEffect, useMemo, useRef, useState } from "react";
import {
  Action, Button, Divider, HStack, MetalView, Spacer, Symbol, Text, VStack,
  ZStack, bridgeStats,
} from "glasswave";
import { Catalog } from "./Catalog";
import { Telemetry } from "./Telemetry";
import { SignalFeed } from "./feed";
import { coordinates, counts, createCatalog, initialCamera, parameters, particleBuffer, type Satellite } from "./simulation";
import { amber, aqua, base, edge, mint, panel, paper, raised, soft } from "./theme";
import { world } from "./world";
import shader from "./orbit.metal" with { type: "text" };

export const windowOptions = {
  title: "Relay", width: 1150, height: 775, minWidth: 1000, minHeight: 665,
  appearance: "dark", background: base,
} as const;

function Performance() {
  const [status, setStatus] = useState("Sampling…");
  useEffect(() => {
    let prev = bridgeStats(), start = performance.now();
    const timer = setInterval(() => {
      const next = bridgeStats(), now = performance.now(), dt = (now-start)/1000;
      const rate = Math.round((next.commands-prev.commands)/dt);
      const kb = (next.bytes-prev.bytes)/1000/dt;
      setStatus(next.nodes.toLocaleString("en-US") + " nodes   " + rate + " ops/s   " + kb.toFixed(1) + " kB/s");
      prev = next;
      start = now;
    },1000);
    return () => clearInterval(timer);
  }, []);
  return <Text size={11} mono color={soft} singleLine help="Live native model nodes, binary commands and outbound bytes per second">{status}</Text>;
}

const speeds = [1, 30, 60, 240];
function clock(seconds: number) {
  return new Date((43200 + seconds)*1000).toISOString().slice(11,19);
}
function degrees(radians: number, directions: string) {
  return Math.abs(radians*180/Math.PI).toFixed(1) + "°" + directions[Number(radians < 0)];
}

type SceneProps = {
  active: Satellite; catalog: Satellite[]; starred: boolean; star: () => void;
  feed: SignalFeed; burst: boolean; playing: boolean; play: () => void;
};

function OrbitView({active, catalog, starred, star, feed, burst, playing, play}: SceneProps) {
  const [camera, setCamera] = useState(initialCamera);
  const [grid, setGrid] = useState(true);
  const [fps, setFPS] = useState(0);
  const [speed, setSpeed] = useState(60);
  const [time, setTime] = useState(0);
  const [error, setError] = useState("");
  const latest = useRef({at:performance.now(),time:0});
  const fleet = useMemo(() => particleBuffer(catalog),[catalog]);
  const position = coordinates(active,time);
  const cameraData = parameters(active,camera,grid,catalog.length);

  function stats(fps: number, time: number) {
    if (fps > 0) setFPS(Math.round(fps));
    setTime(time);
    latest.current = {at:performance.now(),time};
  }
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      const { at, time } = latest.current;
      const elapsed = time + Math.min(1, (performance.now()-at)*.001)*speed;
      if (burst) feed.scan(elapsed, 512);
      else feed.scanWindow(elapsed);
    }, burst ? 125 : 500);
    return () => clearInterval(timer);
  },[feed,burst,playing,speed]);

  function centerSelected() {
    setCamera(v => ({ ...v, ...position }));
  }
  function drag({dx,dy}: {dx: number; dy: number}) {
    setCamera(v => ({ ...v, yaw: (v.yaw-dx*Math.PI*2) % (2*Math.PI),
      pitch: Math.max(-Math.PI/2, Math.min(Math.PI/2, v.pitch + dy*Math.PI)) }));
  }
  const zoom = (change: number) => setCamera(v => ({...v, zoom: Math.min(2.2,Math.max(.7,v.zoom+change))}));
  return <VStack spacing={0} fill grow>
    <ZStack fill grow>
      <MetalView fill grow shader={shader} texture={world} particles={fleet} uniforms={cameraData}
        onStats={stats} onDrag={drag} speed={speed} paused={!playing} onError={setError} />
      <VStack insetX={21} top={20} bottom={18} spacing={12} fill grow>
        <HStack alignY="top">
          <VStack align="leading" spacing={5}>
            <HStack spacing={9}>
              <Symbol icon="circle.fill" symbolSize={8} color={amber} />
              <Text size={21} weight="semibold" singleLine>{active.name}</Text>
              <Button variant="plain" label={starred ? "Remove star" : "Star satellite"} onPress={star}
                icon={starred ? "star.fill" : "star"} color={starred ? amber : soft} width={22} height={22} />
            </HStack>
            <Text mono size={11} color={soft}>{degrees(position.pitch,"NS")}  {degrees(position.yaw,"EW")}</Text>
          </VStack>
          <Spacer />
          <HStack height={32} insetX={13} spacing={7} glass="capsule">
            <Symbol icon="circle.fill" symbolSize={6} color={playing ? mint : amber} />
            <Text size={11} mono>{playing ? fps + " FPS" : "PAUSED"}</Text>
          </HStack>
        </HStack>
        {error && <Text mono size={11} selectable background={0x611c30} insetX={15} top={12} bottom={12}>{error}</Text>}
        <Spacer />
        <HStack>
          <Spacer />
          <VStack spacing={10} width={35} top={10} bottom={10} glass="capsule">
            <Button label="Zoom in" icon="plus" variant="plain" height={20} onPress={() => zoom(.15)} />
            <Button label="Zoom out" icon="minus" variant="plain" height={20} onPress={() => zoom(-.15)} />
            <Button label="Reset camera" icon="globe.americas" variant="plain" height={20} onPress={() => setCamera(initialCamera)} />
          </VStack>
        </HStack>
        <HStack spacing={12}>
          <HStack spacing={9} insetX={12} height={40} glass="capsule">
            <Button label={playing ? "Pause simulation" : "Play simulation"} icon={playing ? "pause.fill" : "play.fill"}
              variant="plain" width={24} height={24} onPress={play} />
            <Divider vertical height={16} />
            <Action label="Change simulation speed" spacing={5} height={29}
              onPress={() => setSpeed(n => speeds[(speeds.indexOf(n)+1)%speeds.length])}>
              <Text size={12} weight="medium" digits>{speed}×</Text>
              <Symbol icon="chevron.up.chevron.down" symbolSize={9} color={soft} />
            </Action>
          </HStack>
          <Text mono size={11} color={soft}>{clock(time)} SIM</Text>
          <Spacer />
          <Text size={11} color={soft}>Drag to rotate</Text>
          <HStack spacing={10} height={40} insetX={14} glass="capsule">
            <Button label="Toggle grid" variant="plain" icon="grid" width={21} height={24}
              color={grid ? aqua : soft} onPress={() => setGrid(b => !b)} />
            <Button label="Center on satellite" variant="plain" icon="scope" width={21} height={24} onPress={centerSelected} />
          </HStack>
        </HStack>
      </VStack>
    </ZStack>
    <HStack fill height={1} background={edge} />
    <Telemetry active={active} time={time} />
  </VStack>;
}

export default function Relay() {
  const [size,setSize] = useState(counts[0]);
  const [selected,pick] = useState(0);
  const [pins,setPins] = useState(new Set<number>());
  const [burst,setBurst] = useState(false);
  const [playing,setPlaying] = useState(true);
  const catalog = useMemo(() => createCatalog(size),[size]);
  const feed = useMemo(() => new SignalFeed(size),[size]);

  function star() {
    setPins(v => {
      const copy = new Set(v);
      if (copy.has(selected)) copy.delete(selected);
      else copy.add(selected);
      return copy;
    });
  }
  return <VStack spacing={0} fill grow>
    <HStack height={54} leading={84} trailing={19} background={base} spacing={12}>
      <HStack spacing={7}>
        <Symbol icon="dot.radiowaves.left.and.right" symbolSize={18} color={aqua} />
        <Text weight="bold" tracking={2.1} size={13}>RELAY</Text>
      </HStack>
      <Text size={11} color={soft}>Orbit simulator</Text>
      <Spacer />
      <Performance />
      <Divider vertical height={18} />
      <Action label="Burst mode" spacing={6} height={28} insetX={10} radius={8} color={burst ? amber : soft}
        background={burst ? 0x3a2d22 : panel} border={burst ? 0x805a31 : edge} selected={burst}
        help="Mount the entire catalog and scan 512 rows every 125 ms while playing" onPress={() => setBurst(b => !b)}>
        <Symbol icon="bolt.fill" symbolSize={11} />
        <Text size={12} weight="medium">Burst</Text>
      </Action>
      <HStack background={raised} height={30} radius={9} insetX={2} spacing={2}>
        {counts.map(n => <Action key={n} label={n.toLocaleString("en-US") + " satellites"} width={42} height={26}
          selected={size===n} radius={7} background={size===n ? 0x395064 : undefined} onPress={() => {
            if (selected>=n) pick(0);
            setSize(n);
          }}>
          <Text size={12} weight="semibold" color={size===n ? paper : soft}>{n/1000}K</Text>
        </Action>)}
      </HStack>
    </HStack>
    <HStack height={1} fill background={edge} />
    <HStack fill grow spacing={0}>
      <Catalog burst={burst} catalog={catalog} feed={feed} selected={selected} pins={pins} pick={pick} />
      <VStack width={1} grow background={edge} />
      <OrbitView catalog={catalog} active={catalog[selected]} starred={pins.has(selected)}
        play={() => setPlaying(v => !v)} playing={playing} feed={feed} star={star} burst={burst} />
    </HStack>
  </VStack>;
}
