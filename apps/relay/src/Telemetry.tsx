import { useMemo, useState } from "react";
import { Button, HStack, Spacer, Symbol, Text, VStack, WebView } from "@foreign-views/swiftui/react";
import { Segments } from "./Segments";
import { series, type Channel, type Satellite } from "./simulation";
import { aqua, edge, mint, panel, paper, soft } from "./theme";
import chart from "./chart.html" with { type: "text" };

function Metric({ label, value }: { label: string; value: string }) {
  return <HStack>
    <Text size={12} color={soft}>{label}</Text><Spacer />
    <Text size={12} mono color={paper}>{value}</Text>
  </HStack>;
}

export function Telemetry({ active, time }: {active: Satellite; time: number}) {
  const [channel, setChannel] = useState<Channel>("Signal");
  const [minutes, setMinutes] = useState(20);
  const [probe, setProbe] = useState(-1);
  const samples = useMemo(() => series(active.id,time,channel,minutes), [active.id,time,channel,minutes]);
  const payload = useMemo(() => JSON.stringify({samples,minutes,channel}), [samples,minutes,channel]);
  const isSignal = channel === "Signal";
  const output = samples[probe < 0 ? 120 : probe];
  function inspect(message: string) {
    const v = Number(message);
    if (Number.isInteger(v) && String(v) === message && v >= -1 && v < samples.length) setProbe(v);
  }
  return <HStack background={panel} height={174} spacing={20} insetX={21} top={15} bottom={15}>
    <VStack width={192} spacing={11}>
      <HStack spacing={6} height={23}>
        <Symbol icon="scope" symbolSize={13} color={soft} />
        <Text weight="semibold">Orbit</Text>
        <Spacer />
      </HStack>
      <Metric label="Altitude" value={active.altitude + " km"} />
      <Metric label="Velocity" value={active.velocity.toFixed(2) + " km/s"} />
      <Metric label="Period" value={(active.period/60).toFixed(1) + " min"} />
      <Metric label="Inclination" value={(active.orbit[1]*180/Math.PI).toFixed(1) + "°"} />
    </VStack>
    <VStack width={1} grow background={edge} />
    <VStack spacing={7} fill>
      <HStack spacing={10}>
        <Segments compact options={["Signal","Power"] as const} value={channel} onChange={setChannel} />
        <Text mono weight="medium" size={13} color={isSignal ? aqua : mint}>{output.toFixed(1)}{isSignal ? " dBm" : "%"}</Text>
        <Spacer />
        {probe >= 0 && <Text mono size={10} color={soft}>{((120-probe)*minutes/120).toFixed(1)}m ago</Text>}
        <Button variant="plain" label={minutes+" min"} help="Switch between 20 and 60 minutes of history"
          color={soft} onPress={() => setMinutes(n => n === 20 ? 60 : 20)} />
      </HStack>
      <WebView fill grow html={chart} interactive onMessage={inspect} payload={payload} />
    </VStack>
  </HStack>;
}
