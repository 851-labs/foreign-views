import { useEffect, useState } from "react";
import { Action, Button, Divider, HStack, Menu, Spacer, Symbol, Text, VStack } from "@foreign-views/swiftui/react";
import type { Dashboard } from "@foreign-views/core/inspect/client";
import { Changes, Events, Metrics } from "./Activity";
import { Hierarchy, Properties } from "./Hierarchy";
import { bytes, client, nameOf, pageSize, useReading, type Client, type Refresh } from "./model";
import { blue, canvas, dim, edge, gold, Message, mint, pane, paper, raised, Rule, Separator, soft } from "./theme";

export const windowOptions = {
  title: "Foreign Views Inspector", width: 1180, height: 770, minWidth: 1040, minHeight: 620,
  appearance: "dark", background: canvas, trafficLights: "inset",
} as const;

function Welcome({ failed }: { failed?: boolean }) {
  return <VStack spacing={13} fill grow background={canvas}>
    <Symbol icon="square.stack.3d.up" symbolSize={34} color={blue} bottom={4} />
    <Text size={20} weight="semibold" color={paper}>{failed ? "Couldn’t find local apps" : "Waiting for an app"}</Text>
    <Text size={13} color={soft}>Run this command from the Foreign Views checkout to inspect Lumen.</Text>
    <HStack height={43} spacing={12} insetX={17} background={pane} border={edge} radius={10}>
      <Symbol icon="terminal" symbolSize={14} color={dim} />
      <Text mono size={13} color={mint} selectable>FOREIGN_VIEWS_INSPECT=1 bun run dev lumen</Text>
    </HStack>
    <Text size={12} color={dim} top={4}>Add FOREIGN_VIEWS_INSPECT_LABELS=1 to include the app title and control labels.</Text>
  </VStack>;
}

function Session({ source, refresh, dashboard }: { source: Client; refresh: Refresh; dashboard: Dashboard }) {
  const { info, bridge, events, frames } = dashboard;
  const [{ search, offset }, setFilter] = useState({ search: "", offset: 0 });
  const [picked, pick] = useState<number>();
  const version = { ...refresh, revision: refresh.revision + "." + info.commits };
  const page = useReading(offset + ":" + search, () => source.tree(info.pid, offset, search), version);
  // On connection, show an actual control or drawing surface when one is
  // visible near the top. A search or page change always starts at row one.
  const rows = page?.value?.nodes;
  const initial = search || offset ? undefined : rows?.slice(0, 15).find(row =>
    !row.hidden && !row.disabled && (row.actions.length || row.kind === "metal" || row.kind === "web"));
  const selected = picked ?? initial?.id ?? rows?.[0]?.id;
  const detail = useReading(String(selected), async () =>
    selected === undefined ? undefined : source.node(info.pid, selected), version);

  function filter(search: string, offset: number) {
    setFilter({ search, offset });
    pick(undefined);
  }
  // A virtualized tree can shrink by thousands of rows in a single commit.
  const total = page?.value?.total;
  useEffect(() => {
    if (total !== undefined && offset > 0 && offset >= total)
      filter(search, Math.max(0, Math.floor((total - 1) / pageSize) * pageSize));
  }, [total, offset, search]);

  return <>
    <Metrics {...dashboard} />
    <Rule />
    <HStack spacing={0} fill grow>
      <Hierarchy page={page?.value} failed={page?.failed} labels={info.labels} offset={offset} search={search}
        filter={filter} selected={selected} pick={pick} />
      <Separator />
      <VStack spacing={0} fill grow>
        <Properties detail={detail?.value} failed={detail?.failed} selected={selected} pick={pick} />
        <Rule />
        <Events log={events} selected={selected} pick={pick} />
      </VStack>
      <Separator />
      <Changes commits={bridge.recent} selected={selected} pick={pick} />
    </HStack>
    <Rule />
    <HStack fill height={31} insetX={16} background={canvas} spacing={11}>
      <Symbol icon="eye" symbolSize={12} color={dim} />
      <Text size={11} color={soft}>Read-only viewer</Text>
      <Text size={11} color={dim}>{info.labels ? "Control labels visible" : "Control labels hidden"}</Text>
      {info.errors > 0 && <Text size={11} color={gold}>{info.errors} errors</Text>}
      <Spacer />
      {frames.fps !== undefined && <Text size={11} mono color={mint} help={"Metal view #" + frames.metalId}>
        {Math.round(frames.fps)} FPS
      </Text>}
      <Text size={11} digits color={soft}>{info.nodes.toLocaleString()} views</Text>
      <Divider vertical height={12} />
      <Text size={11} digits color={soft}>{info.commits.toLocaleString()} commits</Text>
      <Text size={11} digits color={soft}>{bridge.commands.toLocaleString()} commands</Text>
      <Text size={11} mono color={soft}>{bytes(bridge.bytes)}</Text>
    </HStack>
  </>;
}

export default function Inspector({ source = client }: { source?: Client }) {
  const [pid, setPid] = useState<number>();
  const [refresh, update] = useState({ paused: false, revision: 0 });
  const apps = useReading("apps", source.discover, refresh, 2400);
  const targets = apps?.value ?? [];
  const target = targets.find(t => t.pid === pid) ?? targets[0];
  // Keep the selected process when a second app starts with a lower PID.
  useEffect(() => { setPid(target?.pid); }, [target?.pid]);
  const data = useReading(String(target?.pid), async () => target ? source.watch(target.pid) : undefined, refresh, 900);
  const { paused } = refresh;

  return <VStack spacing={0} fill grow background={canvas}>
    <HStack fill height={54} spacing={11} leading={88} trailing={16} background={pane}>
      <Symbol icon="square.stack.3d.up" symbolSize={18} weight="medium" color={blue} />
      <Text size={15} weight="semibold" color={paper}>Foreign Views Inspector</Text>
      {target && <>
        <Divider vertical height={19} insetX={5} />
        <Menu variant="borderless" label={nameOf(target)} maxWidth={340} help="Select a local app">
          {targets.map(t => <Button key={t.pid} label={nameOf(t)} selected={t.pid === target.pid} onPress={() => setPid(t.pid)} />)}
        </Menu>
      </>}
      <Spacer />
      <Symbol icon="circle.fill" symbolSize={7} color={paused ? gold : data?.value ? mint : dim} />
      <Text size={12} color={soft}>{paused ? "Paused" : data?.value ? "Live" : "Searching"}</Text>
      {(target || paused) && <Action label={paused ? "Resume" : "Pause"} spacing={6}
        height={27} insetX={10} radius={7} background={raised} color={paper}
        help={paused ? "Resume automatic refresh" : "Pause automatic refresh. You can still inspect views."}
        onPress={() => update(s => ({ paused: !s.paused, revision: s.revision + Number(s.paused) }))}>
        <Symbol icon={paused ? "play.fill" : "pause.fill"} symbolSize={10} />
        <Text size={12} weight="medium">{paused ? "Resume" : "Pause"}</Text>
      </Action>}
      <Button label="Refresh" icon="arrow.clockwise" variant="plain" shortcut="cmd+r" color={soft} width={25} height={27}
        onPress={() => update(s => ({ ...s, revision: s.revision + 1 }))} />
    </HStack>
    <Rule />
    {!apps ? <Message text="Looking for local apps…" /> :
      !target ? <Welcome failed={apps.failed} /> :
      !data?.value ? <Message text={data?.failed ? "Connection lost. Refresh to reconnect." : "Connecting…"} /> :
      <Session key={target.pid} source={source} dashboard={data.value} refresh={refresh} />}
  </VStack>;
}
