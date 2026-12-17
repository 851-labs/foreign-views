import { useEffect, useMemo, useRef, useState } from "react";
import { bridgeStats } from "@foreign-views/react";
import { MetalView } from "@foreign-views/metal/react";
import {
  Action, Button, Divider, HStack, Menu, Spacer, Symbol, Text, VStack, ZStack,
} from "@foreign-views/swiftui/react";
import { Catalog } from "./Catalog";
import { Segments } from "./Segments";
import { Telemetry } from "./Telemetry";
import { SignalFeed } from "./feed";
import { batchBindings } from "@foreign-views/core";
import { coordinates, counts, createCatalog, initialCamera, parameters, particleBuffer, type Satellite } from "./simulation";
import { amber, aqua, base, edge, mint, panel, soft } from "./theme";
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
// Between the driver's once-a-second time samples, estimate the current
// location for a one-shot camera move and the next batch of radio samples.
function elapsed(sample: {at: number; time: number; rate: number}, now = performance.now()) {
  return sample.time + Math.min(1, (now-sample.at)/1000)*sample.rate;
}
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
  const [camera, setCamera] = useState({...initialCamera, version: 0});
  const [grid, setGrid] = useState(true);
  const [fps, setFPS] = useState(0);
  const [speed, setSpeed] = useState(60);
  const [time, setTime] = useState(0);
  const [error, setError] = useState("");
  const latest = useRef({at:performance.now(), time:0, rate:speed});
  const fleet = useMemo(() => particleBuffer(catalog),[catalog]);
  const position = coordinates(active,time);
  const cameraData = useMemo(() => parameters(active,camera,grid,catalog.length),
    [active,camera,grid,catalog.length]);

  function stats(fps: number, time: number) {
    if (fps > 0) setFPS(Math.round(fps));
    setTime(time);
    latest.current = {at:performance.now(), time, rate:playing ? speed : 0};
  }
  useEffect(() => {
    const at = performance.now();
    latest.current = {at, time:elapsed(latest.current,at), rate:playing ? speed : 0};
  },[playing,speed]);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      const seconds = elapsed(latest.current);
      batchBindings(() => {
        if (burst) feed.scan(seconds, 512);
        else feed.scanWindow(seconds);
      });
    }, burst ? 125 : 500);
    return () => clearInterval(timer);
  },[feed,burst,playing]);

  // Native drags adjust the yaw and pitch in frame parameters 5 and 6.
  // Send a token even if a repeated reset targets the same two angles.
  function centerSelected() {
    const target = playing ? coordinates(active,elapsed(latest.current)) : position;
    setCamera(v => ({ ...v, ...target, version:v.version+1 }));
  }
  function resetCamera() {
    setCamera(v => ({ ...initialCamera, version:v.version+1 }));
  }
  function zoom(delta: number) {
    setCamera(v => ({ ...v, zoom:Math.min(220, Math.max(70, Math.round(v.zoom*100)+delta))/100 }));
  }
  return <VStack spacing={0} fill grow>
    <ZStack fill grow>
      <MetalView fill grow shader={shader} texture={world} particles={fleet} uniforms={cameraData}
        orbitOffset={5} interactionReset={camera.version} onStats={stats}
        speed={speed} paused={!playing} onError={setError} />
      <VStack insetX={21} top={20} bottom={18} spacing={12} fill grow>
        <HStack alignY="top">
          <VStack align="leading" spacing={5}>
            <HStack spacing={9}>
              <Symbol icon="circle.fill" symbolSize={8} color={amber} />
              <Text size={21} weight="semibold" singleLine>{active.name}</Text>
              <Button variant="plain" label={starred ? "Remove star" : "Star satellite"} onPress={star}
                shortcut="cmd+d" bounce={Number(starred)} icon={starred ? "star.fill" : "star"}
                color={starred ? amber : soft} width={22} height={22} />
            </HStack>
            <Text mono size={11} color={soft}>{degrees(position.pitch,"NS")}  {degrees(position.yaw,"EW")}</Text>
          </VStack>
          <Spacer />
          <HStack height={32} insetX={13} spacing={7} glass="capsule">
            <Symbol icon="circle.fill" symbolSize={6} color={playing ? mint : amber} />
            <Text size={11} mono>{!playing ? "PAUSED" : fps ? fps + " FPS" : "LIVE"}</Text>
          </HStack>
        </HStack>
        {error && <Text mono size={11} selectable background={0x611c30} insetX={15} top={12} bottom={12}>{error}</Text>}
        <Spacer />
        <HStack>
          <Spacer />
          <VStack spacing={6} width={42} top={9} bottom={9} glass="capsule">
            <Button label="Zoom in" icon="plus" variant="plain" width={30} height={22}
              disabled={camera.zoom >= 2.2} shortcut="cmd+=" onPress={() => zoom(15)} />
            <Text digits size={10} color={soft}>{Math.round(camera.zoom*100)}%</Text>
            <Button label="Zoom out" icon="minus" variant="plain" width={30} height={22}
              disabled={camera.zoom <= .7} shortcut="cmd+-" onPress={() => zoom(-15)} />
            <Button label="Reset camera" icon="globe.americas" variant="plain" width={30} height={22}
              shortcut="cmd+0" onPress={resetCamera} />
          </VStack>
        </HStack>
        <HStack spacing={12}>
          <HStack spacing={9} insetX={12} height={40} glass="capsule">
            <Button label={playing ? "Pause simulation" : "Play simulation"} icon={playing ? "pause.fill" : "play.fill"}
              variant="plain" width={24} height={24} onPress={play} />
            <Divider vertical height={16} />
            <HStack spacing={2}>
              <Action label="Change simulation speed" height={29} help="Cycle through simulation speeds"
                onPress={() => setSpeed(n => speeds[(speeds.indexOf(n)+1)%speeds.length])}>
                <Text size={12} weight="medium" digits>{speed}×</Text>
              </Action>
              <Menu label="Choose simulation speed" icon="chevron.up.chevron.down" variant="plain"
                width={18} height={29} symbolSize={9} color={soft}>
                {speeds.map(rate => <Button key={rate} label={rate+"×"} selected={speed===rate}
                  onPress={() => setSpeed(rate)} />)}
              </Menu>
            </HStack>
          </HStack>
          <Text mono size={11} color={soft}>{clock(time)} SIM</Text>
          <Spacer />
          <Text size={11} color={soft}>Drag to rotate</Text>
          <HStack spacing={10} height={40} insetX={14} glass="capsule">
            <Button label="Toggle grid" variant="plain" icon="grid" width={21} height={24}
              help={grid ? "Hide latitude and longitude" : "Show latitude and longitude"}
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
        animation="easeInOut" duration={0.18}
        help="Mount the entire catalog and scan 512 rows every 125 ms while playing" onPress={() => setBurst(b => !b)}>
        <Symbol icon="bolt.fill" symbolSize={11} />
        <Text size={12} weight="medium">Burst</Text>
      </Action>
      <Segments options={counts} value={size} label={n => n.toLocaleString("en-US") + " satellites"}
        title={n => n/1000+"K"} onChange={n => {
          if (selected>=n) pick(0);
          setSize(n);
        }} />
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
