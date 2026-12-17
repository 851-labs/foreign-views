import { memo, useDeferredValue, useMemo, useState } from "react";
import { binding } from "@foreign-views/core";
import { Action, Button, HStack, List, Spacer, Symbol, Text, TextField, VStack } from "@foreign-views/swiftui/react";
import { filtered, sorts, type Satellite } from "./simulation";
import { SignalFeed } from "./feed";
import { amber, aqua, dim, mint, panel, paper, raised, soft } from "./theme";

function Signal({id, feed}: {id: number; feed: SignalFeed}) {
  const level = useMemo(() => binding(
    () => feed.read(id), notify => feed.observe(id, notify),
  ).map(dbm => ({ text: dbm, color: dbm > -82 ? mint : dbm > -95 ? soft : amber })), [feed, id]);
  return <Text mono size={11} width={38} bind={level} />;
}

const Row = memo(function Row({ satellite, selected, pinned, pick, feed }: {
  satellite: Satellite; selected: boolean; pinned: boolean; pick: (id: number) => void; feed: SignalFeed;
}) {
  const { id, name, altitude } = satellite;
  return <Action label={name} fill height={37} spacing={5} insetX={8} radius={8}
    background={selected ? 0x213a4c : undefined} selected={selected} onPress={() => pick(id)}>
    <Symbol icon={pinned ? "star.fill" : "circle.fill"} width={12}
      symbolSize={pinned ? 10 : 6} color={pinned ? amber : selected ? aqua : 0x4d6077} />
    <Text size={12} singleLine weight={selected ? "semibold" : "medium"} color={selected ? aqua : paper}>{name}</Text>
    <Spacer />
    <Text mono size={11} color={selected ? paper : soft} width={46}>{altitude}</Text>
    <Signal id={id} feed={feed} />
  </Action>;
});

type Props = {
  catalog: Satellite[]; feed: SignalFeed; burst: boolean; selected: number;
  pins: ReadonlySet<number>; pick: (id: number) => void;
};
export const Catalog = memo(function Catalog({catalog, feed, burst, selected, pins, pick}: Props) {
  const [query, setQuery] = useState("");
  const [focusToken, setFocusToken] = useState(0);
  const search = useDeferredValue(query);
  const [favorites, setFavorites] = useState(false);
  const [order, setOrder] = useState(0);
  const pinsFilter = favorites ? pins : undefined;
  const rows = useMemo(() => filtered(catalog, search, sorts[order], pinsFilter), [catalog,search,order,pinsFilter]);
  const reset = () => { setQuery(""); setFavorites(false); };
  const focusSearch = () => setFocusToken(n => n+1);

  function submitSearch() {
    // Return can arrive in the same native event batch as the last keystroke,
    // before React has rendered the deferred list.
    const matches = search === query ? rows : filtered(catalog, query, sorts[order], pinsFilter);
    if (matches[0]) pick(matches[0].id);
  }

  return <VStack width={267} grow spacing={0} background={panel} align="leading">
    <VStack spacing={13} insetX={16} top={17} bottom={9}>
      <HStack spacing={7}>
        <Text size={17} weight="semibold">{favorites ? "Starred" : "Catalog"}</Text>
        <Text size={11} digits color={soft} background={raised} height={20} insetX={7} radius={6}>{rows.length.toLocaleString("en-US")}</Text>
        <Spacer />
        <Button label={favorites ? "Show all" : "Show starred"} icon={favorites ? "star.fill" : "star"}
          variant="plain" color={favorites ? amber : soft} width={22} height={22} onPress={() => setFavorites(v => !v)} />
      </HStack>
      <HStack insetX={10} spacing={7} height={31} background={raised} radius={9} transition>
        <Button label="Search catalog" icon="magnifyingglass" variant="plain" symbolSize={12} color={soft}
          shortcut="cmd+f" help="Find by name or altitude in km (⌘F)" onPress={focusSearch} />
        <TextField label="Find satellite" value={query} focusToken={focusToken} onChange={setQuery} onSubmit={submitSearch} />
        {query && <Button label="Clear search" icon="xmark.circle.fill" color={soft} variant="plain" transition
          onPress={() => { setQuery(""); focusSearch(); }} />}
      </HStack>
    </VStack>
    <HStack height={32} leading={19} trailing={17} spacing={5}>
      <Action label="Change sort" help="Cycle between catalog order, highest altitude and name"
        spacing={4} onPress={() => setOrder(n => (n+1)%sorts.length)}>
        <Symbol icon="arrow.up.arrow.down" symbolSize={10} color={soft} />
        <Text size={11} weight="medium" color={soft}>{sorts[order]}</Text>
      </Action>
      <Spacer />
      <Text size={10} mono width={46} color={dim}>KM</Text>
      <Text size={10} mono width={38} color={dim} help="Last signal sample">dBm</Text>
    </HStack>
    {rows.length > 0 ?
      <List data={rows} keyOf={s => s.id} rowHeight={39} windowed={!burst} fill grow insetX={9} indicator={false}>
        {s => <Row satellite={s} selected={s.id === selected} pinned={pins.has(s.id)} pick={pick} feed={feed} />}
      </List> :
      <VStack fill grow spacing={12}>
        <Symbol icon={favorites ? "star" : "magnifyingglass"} symbolSize={26} color={dim} />
        <Text weight="medium" color={soft}>{favorites ? "No starred matches" : "No matches"}</Text>
        <Button label="Show catalog" onPress={reset} />
      </VStack>}
    <HStack fill height={35} insetX={17} spacing={7} background={0x121c29}>
      <Symbol icon="star.fill" color={amber} symbolSize={10} />
      <Text size={11} color={soft}>{catalog.reduce((n,s) => n+Number(pins.has(s.id)),0)} starred</Text>
      <Spacer />
      <Text size={11} color={burst ? amber : dim} help="Burst keeps every React row mounted">{burst ? "All rows mounted" : "Windowed list"}</Text>
    </HStack>
  </VStack>;
});
