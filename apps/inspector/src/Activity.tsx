import { useState } from "react";
import { Action, HStack, List, Spacer, Symbol, Text, VStack } from "@foreign-views/swiftui/react";
import type { Change, Commit, Dashboard, EventLog } from "@foreign-views/core/inspect/client";
import { bytes, duration, time } from "./model";
import { active, blue, canvas, dim, gold, Heading, Message, mint, pane, paper, raised, Rule, Separator, soft, violet } from "./theme";

function Metric({ title, value, caption, color, series }: {
  title: string; value: string; caption: string; color: number; series: number[];
}) {
  const peak = Math.max(...series, Number.EPSILON);
  return <VStack fill align="leading" spacing={4} insetX={18}>
    <Text size={12} weight="medium" color={soft}>{title}</Text>
    <HStack fill height={29} spacing={6}>
      <Text size={21} digits weight="semibold" singleLine scale={0.74} color={paper}>{value}</Text>
      <Spacer />
      {series.length > 1 && <HStack alignY="bottom" height={24} spacing={1.5}
        help={title + " over the last " + series.length + " samples, scaled to the peak"}>
        {series.map((sample, i) => <VStack key={i} width={3} radius={1}
          height={Math.max(1, Math.round(sample / peak * 24))} background={color} opacity={0.45 + (i+1) / series.length * 0.55} />)}
      </HStack>}
    </HStack>
    <Text size={11} digits color={dim} singleLine>{caption}</Text>
  </VStack>;
}

export function Metrics({ frames, bridge }: Dashboard) {
  const recent = bridge.recent, last = recent.at(-1);
  return <HStack fill spacing={0} height={97} background={canvas}>
    <Metric title="JS event pump · mean" color={mint} series={frames.recent}
      value={frames.pumps ? duration(frames.pumpMs) : "—"}
      caption={frames.pumps ? "P95  " + duration(frames.p95Ms) + "     Peak  " + duration(frames.maxMs) : "Waiting for samples"} />
    <Separator />
    <Metric title="Encode · latest" color={violet} series={recent.map(c => c.encodeMs)}
      value={last ? duration(last.encodeMs) : "—"} caption={duration(bridge.encodeMs) + " cumulative"} />
    <Separator />
    <Metric title="Native apply · latest" color={blue} series={recent.map(c => c.nativeMs)}
      value={last ? duration(last.nativeMs) : "—"} caption={duration(bridge.nativeMs) + " cumulative"} />
    <Separator />
    <Metric title="Packet · latest" color={gold} series={recent.map(c => c.bytes)}
      value={last ? bytes(last.bytes) : "—"}
      caption={last ? count(last.commands, "command") + "   ·   " + count(last.properties, "property", "properties") : "Waiting for a commit"} />
  </HStack>;
}
function count(n: number, one: string, plural = one + "s") {
  return n.toLocaleString() + " " + (n === 1 ? one : plural);
}

type Selection = { selected?: number; pick: (id: number) => void };
export function Events({ log, selected, pick }: Selection & { log: EventLog }) {
  const events = log.recent.toReversed().map((e, i) => ({ ...e, seq: log.count - i }));
  return <VStack spacing={0} fill height={202} background={pane}>
    <Heading title="Input events" meta={log.count.toLocaleString() + " total"} />
    {events.length ? <List data={events} rowHeight={29} fill grow insetX={9} keyOf={event => event.seq}>
      {(event, i) => <Action label={"Inspect " + event.event + " event on #" + event.id} fill height={27} radius={6}
        background={selected === event.id ? active : i % 2 ? canvas : undefined} selected={selected === event.id}
        onPress={() => pick(event.id)} spacing={8} insetX={8}
        help={event.source + " input at " + time(event.atMs) + " • dispatch time for the entire batch"}>
        <Text size={10} mono color={dim}>{time(event.atMs)}</Text>
        <Symbol icon={event.source === "inspector" ? "terminal" : "cursorarrow"} symbolSize={10} color={dim} />
        <Text size={12} weight="medium" color={paper} singleLine>{event.event}</Text>
        <Text size={11} mono color={blue}>#{event.id}</Text>
        <Spacer />
        {event.batch != null && <Text size={10} color={gold} mono singleLine>
          {(event.firstCommit ? "→ #" + event.firstCommit + "   " : "") + bytes(event.bytes ?? 0)}
        </Text>}
        <Text size={11} mono color={mint} singleLine>{duration(event.batchMs)}</Text>
      </Action>}
    </List> : <Message text="Interact with the app to see input events." />}
    <HStack fill insetX={16} height={29}>
      <Text size={11} color={dim}>Batch duration</Text><Spacer />
      <Text size={11} digits color={soft}>{duration(log.dispatchMs)} total dispatch</Text>
    </HStack>
  </VStack>;
}

type ActivityRow = { commit: Commit; change?: Change; key: string };
const opColor = { patch: violet, splice: gold, create: mint, invoke: gold };
const opIcon = { patch: "pencil", splice: "arrow.left.arrow.right", create: "plus", invoke: "bolt" };

export function Changes({ commits, selected, pick }: Selection & { commits: Commit[] }) {
  const [folded, setFolded] = useState<Set<number>>(new Set());
  const rows: ActivityRow[] = [];
  for (const commit of commits.toReversed()) {
    rows.push({ key: String(commit.seq), commit });
    if (!folded.has(commit.seq)) commit.changes.forEach((change, i) =>
      rows.push({ key: commit.seq + "." + i, commit, change }));
  }
  function fold(seq: number) {
    const next = new Set([...folded].filter(n => n >= commits[0].seq));
    if (next.has(seq)) next.delete(seq);
    else next.add(seq);
    setFolded(next);
  }

  return <VStack spacing={0} grow width={366} background={pane}>
    <Heading title="Recent changes" meta={count(commits.length, "commit")} />
    {rows.length === 0 ? <Message text="Waiting for the first commit…" /> :
      <List fill grow data={rows} rowHeight={31} keyOf={row => row.key} insetX={9}>
        {({ commit: c, change }) => change ?
          <Action fill height={28} insetX={10} radius={6} spacing={7} selected={selected === change.id}
            label={"Inspect " + change.op + " #" + change.id + " in commit " + c.seq}
            help={change.keys.join(", ") || (change.op === "invoke" ? "Native command" : change.op === "splice" ? "Child order changed" : "View created")}
            background={selected === change.id ? active : undefined} onPress={() => pick(change.id)}>
            <Symbol icon={opIcon[change.op]} color={opColor[change.op]} width={13} symbolSize={10} />
            <Text size={11} mono color={opColor[change.op]}>{change.op}</Text>
            <Text size={11} weight="medium" mono color={paper}>#{change.id}</Text>
            <Text size={11} mono singleLine color={soft}>
              {change.keys.join(", ") || (change.op === "splice" ? "children" : "")}
            </Text>
            <Spacer />
          </Action> :
          <Action fill height={29} insetX={9} spacing={8} radius={6} background={raised}
            label={(folded.has(c.seq) ? "Expand" : "Collapse") + " commit " + c.seq}
            disabled={!c.changes.length} onPress={() => fold(c.seq)}
            help={"Encode " + duration(c.encodeMs) + " • Native " + duration(c.nativeMs) +
              (c.lifetime ? " • " + c.lifetime.mounts + " mounted, " + c.lifetime.unmounts + " unmounted " +
                c.lifetime.replaced.map(p => "#" + p.old + " → #" + p.next).join(", ") : "") +
              (c.commands > c.changes.length ? " • Showing the first " + c.changes.length + " commands" : "")}>
            <Symbol icon={folded.has(c.seq) ? "chevron.right" : "chevron.down"} width={10} symbolSize={9} color={dim} />
            <Text size={11} mono color={paper}>#{c.seq}</Text>
            <Text size={10} mono color={dim}>{time(c.atMs)}</Text>
            {!!c.lifetime?.replaced.length && <Text size={10} mono color={mint}>
              {"↻ " + c.lifetime.replaced.length}
            </Text>}
            <Spacer />
            <Text size={11} color={soft} digits singleLine>{count(c.commands, "op")}</Text>
            <Text size={11} mono color={gold} singleLine>{bytes(c.bytes)}</Text>
          </Action>}
      </List>}
    <Rule />
    <Text size={11} height={30} color={dim}>Up to 32 changes per commit</Text>
  </VStack>;
}
