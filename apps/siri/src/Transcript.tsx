import { useState } from "react";
import { Action, Button, HStack, Image, ScrollView, Spacer, Symbol, Text, VStack } from "@foreign-views/swiftui/react";
import { mapIcon, route, thumbnails } from "./illustrations";
import { attachments, type Attachment, type EventCard, type Thread, type Turn } from "./model";

const cyan = 0x9ee1e7;
const secondaryCyan = 0x7fb4b9;
const ink = 0xdedede;

export function AttachmentPreview({ item }: { item: Attachment }) {
  return <HStack spacing={8} insetX={8} height={44} radius={11} background={0x44444b}>
    {item === "meadow"
      ? <Image source={thumbnails.meadow} width={32} height={32} radius={6} />
      : <Symbol icon={attachments[item].icon} symbolSize={17} color={cyan} />}
    <Text size={12}>{attachments[item].name}</Text>
  </HStack>;
}

function CalendarEntry({ event, toggle }: { event: EventCard; toggle: () => void }) {
  const [expanded, setExpanded] = useState(false);
  return <VStack spacing={0} fill align="leading" top={31.5}>
    <Text size={13} weight="bold" color={ink} leading={6} bottom={10}>{event.day}</Text>
    <Action label={event.title} fill height={60} leading={8} trailing={8} spacing={6} radius={8}
      help="View sample event" background={0x314446} onPress={() => setExpanded(v => !v)}>
      <VStack width={4} height={44} radius={2} background={cyan} />
      <VStack align="leading" spacing={0}>
        <Text size={13} weight="semibold" color={cyan} singleLine>{event.title}</Text>
        <HStack spacing={2} color={secondaryCyan}>
          <Symbol icon="location.circle" symbolSize={9} />
          <Text size={11} singleLine>{event.location}</Text>
        </HStack>
        <HStack spacing={2} color={secondaryCyan}>
          <Symbol icon="clock" symbolSize={9} />
          <Text size={11} singleLine>{event.when}</Text>
        </HStack>
      </VStack>
      <Spacer />
    </Action>
    {expanded && <HStack fill top={12} spacing={10}>
      <Text size={12} secondary>Sample event only</Text>
      <Spacer />
      <Button label={event.removed ? "Restore event" : "Remove event"} onPress={() => { toggle(); setExpanded(false); }} />
      <Button label="Done" onPress={() => setExpanded(false)} />
    </HStack>}
    <HStack top={22} leading={19.5} spacing={2.5} height={38}>
      <Symbol icon={event.removed ? "minus.circle.fill" : "checkmark.circle.fill"}
        symbolSize={14.5} weight="semibold" color={event.removed ? 0xfe635c : 0x30d158} />
      <Text size={13} color={ink}>{event.removed ? "Removed" : "Created"}</Text>
    </HStack>
  </VStack>;
}

function Directions() {
  const [expanded, setExpanded] = useState(false);
  return <VStack top={38} leading={16} align="leading" spacing={12}>
    <Action label="Maps" help="Show sample route" height={21} insetX={8} spacing={3}
      background={0x2e2e32} radius={11} onPress={() => setExpanded(v => !v)}>
      <Image source={mapIcon} width={9} height={9} radius={2} />
      <Text size={10} weight="medium" color={0x98989a}>Maps</Text>
    </Action>
    {expanded && <VStack spacing={8} align="leading" insetX={12} top={12} bottom={12} glass={16}>
      <Image source={route} width={320} height={130} radius={8} accessible="Sample route to Mothers Meadow" />
      <HStack width={320}>
        <VStack align="leading" spacing={3}>
          <Text weight="semibold" color={ink}>Mothers Meadow</Text>
          <Text color={0xbababe} size={12}>40 minutes by transit · Sample route</Text>
        </VStack>
        <Spacer />
        <Button label="Done" onPress={() => setExpanded(false)} />
      </HStack>
    </VStack>}
  </VStack>;
}

function Exchange({ turn, previous, toggle }: { turn: Turn; previous?: Turn; toggle: () => void }) {
  const gap = !previous ? 0 : previous.maps ? 45.5 : previous.event ? 71 : 44;
  return <VStack fill align="leading" spacing={0} top={gap}>
    <VStack fill align="trailing" insetX={18} spacing={9}>
      {turn.attachment && <AttachmentPreview item={turn.attachment} />}
      {turn.question && <VStack maxWidth={376} align="trailing">
        <Text size={13} color={0xe1e1e1} insetX={12} top={7} bottom={7}
          background={0x3a3a3b} radius={16} tail="trailing" selectable>{turn.question}</Text>
      </VStack>}
    </VStack>
    <VStack fill align="leading" insetX={18} top={41} bottom={1} spacing={9}>
      {turn.text.split("\n\n").map((paragraph, i) =>
        <Text key={i} size={15} lineHeight={18} color={ink} selectable>{paragraph}</Text>)}
    </VStack>
    {turn.event && <CalendarEntry event={turn.event} toggle={toggle} />}
    {turn.maps && <Directions />}
  </VStack>;
}

const suggestions = [
  ["cloud.sun", "What’s the forecast tomorrow?"],
  ["map", "Show directions to Mothers Meadow"],
  ["calendar", "Add the reading meetup to my calendar"],
];

export function Transcript({ thread, toggleEvent, suggest }: {
  thread: Thread; toggleEvent: (index: number) => void; suggest: (prompt: string) => void;
}) {
  if (!thread.turns.length) return <VStack fill grow spacing={12}>
    <Symbol icon="sparkles" symbolSize={30} color={cyan} />
    <Text size={24} weight="semibold" bottom={8}>How can I help?</Text>
    {suggestions.map(([icon, label]) =>
      <Action key={label} label={label} spacing={10} height={36} insetX={16}
        glass="capsule" onPress={() => suggest(label)}>
        <Symbol icon={icon} symbolSize={14} color={cyan} />
        <Text color={ink}>{label}</Text>
      </Action>)}
    <Text secondary size={12} top={8}>Offline demo with sample replies</Text>
  </VStack>;

  return <ScrollView fill grow insetX={16} indicator={false} lazy={false} spacing={0} scrollToEnd={thread.turns.length}>
    <VStack maxWidth={636} spacing={0} align="leading" top={72} bottom={46}>
      {thread.turns.map((turn, i) =>
        <Exchange key={i} turn={turn} previous={thread.turns[i - 1]} toggle={() => toggleEvent(i)} />)}
    </VStack>
  </ScrollView>;
}
