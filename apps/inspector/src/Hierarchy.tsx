import { useEffect, useState } from "react";
import {
  Action, Button, HStack, List, ScrollView, Spacer, Symbol, Text, TextField, VStack,
} from "@foreign-views/swiftui/react";
import type { Detail, Page, Row } from "@foreign-views/core/inspect/client";
import { kindName, pageSize, swatch } from "./model";
import { active, blue, canvas, dim, gold, Heading, Icon, Message, mint, pane, paper, raised, Rule, soft, violet } from "./theme";

// A branch crossing a page boundary can't be fully collapsed on this page.
export function visibleRows(page: Page, offset: number, search: string, folded: ReadonlySet<number>) {
  const result: { node: Row; foldable: boolean; closed: boolean }[] = [];
  const complete = offset + page.nodes.length >= page.total;
  let skip = Infinity;
  page.nodes.forEach((node, i) => {
    if (node.depth > skip) return;
    const foldable = !search && node.children > 0 &&
      (complete || page.nodes.slice(i+1).some(r => r.depth <= node.depth));
    const closed = foldable && folded.has(node.id);
    skip = closed ? node.depth : Infinity;
    result.push({ node, foldable, closed });
  });
  return result;
}

type Selection = { selected?: number; pick: (id: number) => void };
type TreeProps = Selection & {
  page?: Page; failed?: boolean; labels: boolean; offset: number; search: string;
  filter: (search: string, offset: number) => void;
};

export function Hierarchy({ page, failed, labels, offset, search, selected, pick, filter }: TreeProps) {
  const [folded, setFolded] = useState<Set<number>>(new Set());
  const [input, setInput] = useState(search);
  const [focus, setFocus] = useState(0);
  useEffect(() => {
    if (input === search) return;
    const timer = setTimeout(() => filter(input, 0), 150);
    return () => clearTimeout(timer);
  }, [input, search]);
  function fold(id: number) {
    const next = new Set(folded);
    if (next.has(id)) next.delete(id);
    else {
      next.add(id);
      if (page && data.some(r => r.node.id === selected) &&
          !visibleRows(page, offset, search, next).some(r => r.node.id === selected)) pick(id);
    }
    setFolded(next);
  }
  const data = page ? visibleRows(page, offset, search, folded) : [];
  useEffect(() => {
    if (!page || search || !folded.size) return;
    // Event and commit links can target an element inside a folded branch.
    const ancestors = new Set(folded);
    const byId = new Map(page.nodes.map(node => [node.id, node]));
    for (let parent = byId.get(selected ?? -1)?.parent; parent != null; parent = byId.get(parent)?.parent)
      ancestors.delete(parent);
    if (ancestors.size !== folded.size) setFolded(ancestors);
  }, [selected, page, search]);
  return <VStack width={322} grow spacing={0} background={pane}>
    <Heading title="View hierarchy" meta={page && page.total.toLocaleString() + (search ? " found" : " views")} />
    <VStack fill insetX={12} bottom={10}>
      <HStack fill height={30} spacing={7} insetX={10} radius={8} background={raised}>
        <Button label="Find a view" icon="magnifyingglass" symbolSize={12} color={dim}
          variant="plain" shortcut="cmd+f" onPress={() => setFocus(n => n+1)} />
        <TextField label={labels ? "Type, #ID, @x,y or label" : "Type, #ID or @x,y"} value={input} focusToken={focus}
          help="Use @x,y to inspect a point from the top left, for example @150,170"
          onChange={s => setInput(s.slice(0, 100))} onSubmit={() => {
            if (input !== search) filter(input, 0);
            else if (data[0]) pick(data[0].node.id);
          }} />
        {input && <Button label="Clear filter" icon="xmark.circle.fill" shortcut="escape" variant="plain" color={dim}
          onPress={() => { setInput(""); filter("", 0); }} />}
      </HStack>
    </VStack>
    {data.length ? <List key={offset + ":" + search} fill grow insetX={8} data={data} keyOf={r => r.node.id} rowHeight={28}>
      {({ node, foldable, closed }) => <HStack height={27} spacing={2} fill radius={6}
        background={node.id === selected ? active : undefined}
        leading={search ? 4 : 4 + Math.min(9, node.depth) * 12} trailing={10}>
        {foldable ? <Button icon={closed ? "chevron.right" : "chevron.down"} variant="plain" width={16} height={24}
          label={(closed ? "Expand" : "Collapse") + " view #" + node.id} symbolSize={9} color={soft} onPress={() => fold(node.id)} />
          : !search && <VStack width={16} />}
        <Action label={"Inspect " + kindName(node.kind) + " #" + node.id} selected={node.id === selected}
          fill height={27} spacing={7} onPress={() => pick(node.id)}
          help={[kindName(node.kind), node.label, "Depth " + node.depth].filter(Boolean).join("  ·  ")}>
          <Icon kind={node.kind} />
          <Text size={12} weight="medium" color={node.hidden ? dim : paper} singleLine>{kindName(node.kind)}</Text>
          {node.label && <Text size={11} singleLine color={soft}>{node.label}</Text>}
          <Spacer />
          {node.hidden && <Symbol icon="eye.slash" symbolSize={10} color={dim} />}
          <Text size={10} mono color={node.id === selected ? blue : dim} singleLine>#{node.id}</Text>
        </Action>
      </HStack>}
    </List> : <Message text={failed ? "Couldn’t read the view hierarchy." : !page ? "Reading views…" :
      search ? "No matching views" : "No mounted views"} />}
    <Rule />
    <HStack fill height={30} insetX={15} spacing={6}>
      <Text size={11} color={dim} digits>{page?.nodes.length ?
        (offset+1).toLocaleString() + "–" + (offset + page.nodes.length).toLocaleString() + " of " + page.total.toLocaleString() :
        "No rows"}</Text>
      <Spacer />
      <Button label="Previous page" icon="chevron.left" variant="plain" color={soft} disabled={offset === 0}
        symbolSize={11} width={22} height={24} onPress={() => filter(search, Math.max(0, offset - pageSize))} />
      <Button label="Next page" icon="chevron.right" variant="plain" color={soft} disabled={!page || offset + pageSize >= page.total}
        symbolSize={11} width={22} height={24} onPress={() => filter(search, offset + pageSize)} />
    </HStack>
  </VStack>;
}

export function Properties({ detail, failed, selected, pick }: Selection & { detail?: Detail; failed?: boolean }) {
  const props = Object.entries(detail?.props ?? {}).sort(([a], [b]) => a.localeCompare(b));
  return <VStack fill grow align="leading" spacing={0} background={canvas}>
    <Heading title="Properties" meta={detail && "Depth " + detail.depth + "   ·   " +
      detail.children.toLocaleString() + (detail.children === 1 ? " child" : " children")} />
    {!detail ? <Message text={failed ? "View #" + selected + " is unavailable. It may have unmounted." :
      selected === undefined ? "Select a view or event." : "Reading view…"} /> :
      <ScrollView key={detail.id} fill grow spacing={0} align="leading" insetX={15}>
        <HStack fill spacing={10} top={3} bottom={12}>
          <HStack width={35} height={35} background={raised} radius={9}><Icon kind={detail.kind} size={17} /></HStack>
          <VStack align="leading" spacing={2}>
            <HStack spacing={6}>
              <Text size={16} color={paper} singleLine weight="semibold">{kindName(detail.kind)}</Text>
              <Text size={12} mono color={blue} selectable>#{detail.id}</Text>
            </HStack>
            {detail.label && <Text color={soft} singleLine size={12} help={detail.label}>{detail.label}</Text>}
          </VStack>
          <Spacer />
          {detail.parent !== null && <Action label={"Inspect parent #" + detail.parent} spacing={4} height={26} insetX={7}
            background={raised} radius={6} onPress={() => pick(detail.parent!)}>
            <Symbol icon="arrow.up" symbolSize={10} color={blue} />
            <Text size={11} color={blue} singleLine>Parent #{detail.parent}</Text>
          </Action>}
        </HStack>
        {!!detail.source && <Text size={11} mono color={blue} selectable bottom={8}>
          {detail.source.file + ":" + detail.source.line + ":" + detail.source.column}
        </Text>}
        {!!detail.bounds && <Text size={11} mono color={soft} selectable bottom={8}>
          {"(" + detail.bounds.x.toFixed(1) + ", " + detail.bounds.y.toFixed(1) + ")   " +
            detail.bounds.width.toFixed(1) + " × " + detail.bounds.height.toFixed(1) + " pt"}
        </Text>}
        {(detail.hidden || detail.disabled) && <Text size={12} color={gold} bottom={8}>
          {[detail.hidden && "Hidden", detail.disabled && "Disabled"].filter(Boolean).join("   ·   ")}
        </Text>}
        {!!detail.actions.length && <HStack fill bottom={10}>
          <Text size={12} color={dim}>Input</Text><Spacer />
          <Text size={11} color={mint} mono>{detail.actions.join(", ")}</Text>
        </HStack>}
        <Rule />
        {props.map(([key, value], i) => {
          const color = swatch(key, value);
          const text = color !== undefined ? "#" + color.toString(16).padStart(6, "0").toUpperCase() : String(value);
          const ink = typeof value === "number" ? gold : typeof value === "boolean" ? violet : text.startsWith("[") ? dim : mint;
          return <HStack key={key} fill minHeight={28} spacing={7} insetX={7} top={6} bottom={6}
            background={i % 2 ? pane : undefined} radius={5}>
            <Text size={11} mono color={soft}>{key}</Text>
            <Spacer />
            {color !== undefined && <VStack width={10} height={10} radius={3} background={color} border={dim} />}
            <Text size={11} mono color={ink} selectable help={text}>{text}</Text>
          </HStack>;
        })}
        {props.length === 0 && <Text size={12} top={14} color={dim}>No explicit properties</Text>}
      </ScrollView>}
  </VStack>;
}
