import { useState } from "react";
import { useHotState } from "@foreign-views/react";
import {
  Action, Button, Divider, HStack, Image, Menu, ScrollView, Spacer, Symbol, Text, TextField, VStack,
} from "@foreign-views/swiftui/react";
import { thumbnails } from "./illustrations";
import { filterHistory, filters, type Filter, type Thread } from "./model";

type HistoryProps = {
  threads: Thread[];
  selected: string;
  filter: Filter;
  search: string | null;
  setFilter: (next: Filter) => void;
  setSearch: (next: string | null) => void;
  select: (thread: Thread) => void;
  pin: (thread: Thread) => void;
  remove: (thread: Thread) => void;
};

const blue = 0x148eff;
const muted = 0x737380;

function Preview({ thread, selected, grid }: { thread: Thread; selected: boolean; grid: boolean }) {
  const image = thread.thumbnail && <Image source={thumbnails[thread.thumbnail]}
    width={48} height={48} radius={10} accessible={thread.thumbnail === "code" ? "Code" : "Meadow"} />;
  const title = <Text size={13} weight="semibold" lineLimit={grid ? 2 : 1} color={0xffffff}>{thread.title}</Text>;
  const preview = thread.preview && <Text size={12} lineLimit={2} lineHeight={13}
    color={selected ? 0xc2ddff : grid ? 0xbababf : muted}>{thread.preview}</Text>;

  if (grid) return <VStack fill align="leading" spacing={6}>
    {image ?? <Symbol icon={thread.pinned ? "pin.fill" : "bubble.left"} symbolSize={17} color={0xc2ddff} />}
    {title}
    {!image && preview}
  </VStack>;
  return <>
    <VStack fill align="leading" spacing={1} bottom={preview ? 1 : 0}>
      {title}
      {preview}
    </VStack>
    {image}
  </>;
}

function groupHistory(threads: Thread[]) {
  const sections = new Map<string, Thread[]>([["Pinned", []]]);
  for (const thread of threads) {
    const section = thread.pinned ? "Pinned" : thread.section;
    if (!sections.has(section)) sections.set(section, []);
    sections.get(section)!.push(thread);
  }
  return [...sections].filter(([, items]) => items.length);
}

export function History({ threads, selected, filter, search, setFilter, setSearch, select, pin, remove }: HistoryProps) {
  const [grid, setGrid] = useHotState("siri.grid", false);
  const [deleting, setDeleting] = useState<string>();
  const sections = groupHistory(filterHistory(threads, filter, search ?? ""));

  function item(thread: Thread) {
    const active = thread.id === selected;
    const bounds = { width: grid ? 154 : 316, height: grid ? 104 : 80, radius: grid ? 12 : 8 };
    if (deleting === thread.id) return <VStack key={thread.id} {...bounds} spacing={8} background={0x494955}>
      <Text singleLine>Delete conversation?</Text>
      <HStack spacing={6}>
        <Button label="Cancel" shortcut="escape" onPress={() => setDeleting(undefined)} />
        <Button label="Delete" tint={0xf26262} prominent onPress={() => { remove(thread); setDeleting(undefined); }} />
      </HStack>
    </VStack>;
    return <Action key={thread.id} {...bounds} label={"Open " + thread.title} selected={active}
      onPress={() => select(thread)} insetX={grid ? 12 : 8} spacing={8}
      animation="snappy" duration={0.18} background={active ? blue : grid ? 0x383842 : undefined}>
      <Preview thread={thread} grid={grid} selected={active} />
      <Menu label={"Actions for " + thread.title} variant="context">
        <Button label={thread.pinned ? "Unpin" : "Pin"} icon={thread.pinned ? "pin.slash" : "pin"}
          onPress={() => pin(thread)} />
        <Divider />
        <Button label="Delete…" icon="trash" onPress={() => setDeleting(thread.id)} />
      </Menu>
    </Action>;
  }

  return <VStack width={335.5} grow spacing={0} material="sidebar" background={0x21222f} backgroundOpacity={0.86}>
    <HStack fill trailing={7.5} height={52} spacing={8}>
      <Spacer />
      {filter !== filters[0] && <Action label="Clear filter" onPress={() => setFilter(filters[0])}
        height={26} insetX={10} glass="capsule" spacing={5}>
        <Text size={12} color={0xdedede}>{filter}</Text><Symbol icon="xmark" symbolSize={9} />
      </Action>}
      <Menu label="Display Mode" help="Display Mode" icon="line.3.horizontal.decrease"
        width={36} height={36} color={0xdfdfe0} symbolSize={16} variant="plain" glass="capsule">
        <Button label="Grid" icon="square.grid.2x2" selected={grid} onPress={() => setGrid(true)} />
        <Button label="List" icon="list.bullet" selected={!grid} onPress={() => setGrid(false)} />
      </Menu>
    </HStack>
    {search !== null && <HStack fill insetX={12} spacing={8} bottom={10}>
      <TextField label="Search Conversations" variant="rounded" fill value={search} focusToken={1}
        onChange={setSearch} onSubmit={() => { if (sections.length) select(sections[0][1][0]); }} />
      <Menu label="Filter Conversations" icon="line.3.horizontal.decrease.circle" variant="plain" symbolSize={16}>
        {filters.map(item => <Button key={item} label={item} selected={filter === item} onPress={() => setFilter(item)} />)}
      </Menu>
      <Button label="Cancel Search" icon="xmark.circle.fill" variant="plain" symbolSize={15}
        shortcut="escape" onPress={() => setSearch(null)} />
    </HStack>}
    <ScrollView grow fill spacing={0} align="leading" indicator={false}>
      <VStack spacing={0} align="leading" leading={10} trailing={9.5} bottom={10}>
        {!sections.length && <VStack width={316} spacing={8} top={50}>
          <Symbol icon="magnifyingglass" symbolSize={24} secondary />
          <Text weight="semibold">No Conversations Found</Text>
          <Button label="Show All" onPress={() => { setSearch(null); setFilter(filters[0]); }} />
        </VStack>}
        {sections.map(([heading, rows], i) =>
          <VStack key={heading} align="leading" spacing={0} top={i ? 13 : 0}>
            <Text leading={4} bottom={4} size={13} weight="semibold" color={muted}>{heading}</Text>
            {grid ? rows.map((thread, n) => n % 2 === 0 &&
              <HStack key={thread.id} spacing={8} top={n ? 8 : 0}>
                {item(thread)}
                {rows[n + 1] && item(rows[n + 1])}
              </HStack>) : rows.map(item)}
          </VStack>)}
      </VStack>
    </ScrollView>
  </VStack>;
}
