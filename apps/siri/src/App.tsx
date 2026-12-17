import { useState } from "react";
import { useHotState } from "@foreign-views/react";
import {
  Action, Button, HStack, Menu, Spacer, Symbol, Text, TextField, VStack, ZStack,
} from "@foreign-views/swiftui/react";
import { History } from "./History";
import { AttachmentPreview, Transcript } from "./Transcript";
import {
  attachments, filters, initialThreads, sendMessage, toggleEvent,
  type Attachment, type Filter, type Thread,
} from "./model";

export const windowOptions = {
  title: "Siri AI", width: 1115, height: 960, minWidth: 800, minHeight: 560,
  trafficLights: "inset", appearance: "dark", background: 0x242428,
} as const;

const circle = { width: 36, height: 36, symbolSize: 16, variant: "plain", glass: "capsule" } as const;
const smallCircle = { ...circle, width: 32, height: 32, symbolSize: 15 };
const dictation = "What’s the weather in San Francisco tomorrow?";

export default function Siri() {
  // Keep the conversation and its unsent prompt through a development remount.
  // Focus, menus and microphone previews are transient UI.
  const [threads, setThreads] = useHotState("siri.threads", initialThreads);
  const [selected, setSelected] = useHotState("siri.selected", "park");
  const [search, setSearch] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>(filters[0]);
  const [focus, setFocus] = useState(0);
  const [dictating, setDictating] = useState(false);
  const current = threads.find(t => t.id === selected) ?? threads[0];
  const canSend = !!(current.draft?.trim() || current.attachment);

  function update(next: Thread) {
    setThreads(all => all.map(t => t.id === next.id ? next : t));
  }
  function focusComposer() {
    setSearch(null);
    setFocus(n => n + 1);
  }
  function select(thread: Thread) {
    setSelected(thread.id);
    setDictating(false);
    focusComposer();
  }
  function create() {
    const blank: Thread = {
      id: crypto.randomUUID(), section: "Today", title: "New Conversation", preview: "", turns: [],
    };
    setThreads(all => [blank, ...all]);
    setFilter(filters[0]);
    select(blank);
  }
  function remove(thread: Thread) {
    const others = threads.filter(t => t !== thread);
    setThreads(others);
    if (!others.length) create();
    else if (current === thread) select(others[0]);
  }
  function submit() {
    const next = sendMessage(current);
    if (next !== current) {
      setThreads(all => [next, ...all.filter(t => t.id !== next.id)]);
      setFilter(filters[0]);
      setDictating(false);
    }
    focusComposer();
  }
  function draft(text: string) {
    setDictating(false);
    update({ ...current, draft: text });
  }
  function attach(attachment?: Attachment) {
    update({ ...current, attachment });
    focusComposer();
  }

  return <HStack fill grow spacing={0}>
    <History threads={threads} selected={current.id} filter={filter} search={search} setFilter={setFilter}
      setSearch={setSearch} select={select} pin={row => update({ ...row, pinned: !row.pinned })} remove={remove} />
    <VStack grow width={0.5} background={0x41414c} />
    <VStack fill grow spacing={0} background={windowOptions.background}>
      <ZStack fill grow alignY="top">
        <Transcript key={current.id} thread={current} toggleEvent={i => update(toggleEvent(current, i))}
          suggest={prompt => { draft(prompt); focusComposer(); }} />
        <HStack fill top={8} insetX={8}>
          <Action label="New Conversation" help="New Conversation" shortcut="cmd+n" width={36} height={36}
            glass="capsule" onPress={create}>
            <Symbol icon="square.and.pencil" symbolSize={16.5} weight="medium" offsetY={-1.5} color={0xe2e2e3} />
          </Action>
          <Spacer />
          <Button {...circle} label="Search" shortcut="cmd+f" icon="magnifyingglass"
            onPress={() => { setSearch(search === null ? "" : null); setFocus(0); }} />
        </HStack>
      </ZStack>
      {current.attachment && <HStack fill leading={60} spacing={8}>
        <AttachmentPreview item={current.attachment} />
        <Button label="Remove Attachment" icon="xmark.circle.fill" variant="plain" onPress={() => attach()} />
        <Spacer />
      </HStack>}
      {dictating && <HStack fill leading={60} spacing={8}>
        <Text size={12} secondary>Sample dictation · Microphone off</Text>
        <Button variant="plain" label="Discard dictation" icon="xmark.circle.fill" onPress={() => draft("")} />
        <Spacer />
      </HStack>}
      <HStack fill insetX={16} spacing={12} top={11} bottom={11}>
        <Menu {...smallCircle} label="Add an attachment" help="Add a sample attachment" icon="plus">
          {(Object.keys(attachments) as Attachment[]).map(key =>
            <Button key={key} label={attachments[key].name} icon={attachments[key].icon} onPress={() => attach(key)} />)}
        </Menu>
        <HStack fill height={32} insetX={14} glass="capsule">
          <TextField label="Ask Siri" fill size={13} opacity={current.draft ? 1 : 0.68}
            focusToken={search === null ? focus : 0} value={current.draft ?? ""} onChange={draft} onSubmit={submit} />
        </HStack>
        {canSend
          ? <Button {...smallCircle} label="Send" icon="arrow.up" color={0x69b3ff} onPress={submit} />
          : <Button {...smallCircle} label="Microphone" help="Insert a sample voice prompt" icon="mic"
              onPress={() => { draft(dictation); setDictating(true); focusComposer(); }} />}
      </HStack>
    </VStack>
  </HStack>;
}
