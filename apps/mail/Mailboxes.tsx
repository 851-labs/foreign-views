import { Fragment, useLayoutEffect, useRef, useState, type Dispatch, type RefObject } from "react";
import type { NativeHandle } from "@foreign-views/core";
import { summaryList } from "@foreign-views/appkit";
import { mailSnapshot, rowEdit, tableProps, type MailSnapshot } from "./table";
import { nativeComponent, Action, Button, Divider, HStack, List, Menu, ScrollView, Spacer, Symbol, Text, VStack } from "@foreign-views/react";
import {
  accounts, belongs, correspondent, flags, folderNames, folders, title, unreadCount,
  type Mailbox, type MailEvent, type MailState, type Message,
} from "./model";
import { colors, SidebarToggle } from "./controls";

type Props = { state: MailState; dispatch: Dispatch<MailEvent>; toggleSidebar: () => void };

function MailboxRow({ box, state, dispatch, expanded, toggle, nested = false }: {
  box: Mailbox; state: MailState; dispatch: Dispatch<MailEvent>;
  expanded?: boolean; toggle?: () => void; nested?: boolean;
}) {
  const { folder, account } = box;
  const selected = state.box.folder === folder && state.box.account === account;
  const unread = unreadCount(state, box);
  const count = folder === "Inbox" ? unread : folder === "Sent" ? 0
    : state.messages.filter(m => belongs(m, box)).length;
  const label = title(box);
  const open = () => dispatch({ type: "open", box });
  return <HStack height={32} spacing={0} radius={8} background={selected ? colors.sidebarSelection : undefined}>
    {toggle
      ? <Action label={`${expanded ? "Collapse" : "Expand"} ${label}`} width={16} height={32} onPress={toggle}>
          <Symbol icon={expanded ? "chevron.down" : "chevron.right"} symbolSize={9}
            weight="bold" color={selected ? 0xbfbfcb : colors.muted} offsetX={0.5} offsetY={-0.5} />
        </Action>
      : <VStack width={nested ? 30 : 16} />}
    <Action label={label} selected={selected} fill height={32} spacing={0} trailing={9.5}
      onPress={open}>
      <Symbol icon={account && folder === "Inbox" ? "tray" : folders[folder].icon} symbolSize={17}
        color={selected ? 0x00c0ff : colors.icon} width={24} offsetY={-0.5} />
      <Text leading={6} size={13} singleLine weight={selected ? "semibold" : undefined}>
        {nested ? account! : account ? folder : label}
      </Text>
      <Spacer />
      {count > 0 && <Text size={11} weight="bold" color={selected ? 0x90909e : colors.section}>{count}</Text>}
      <Menu variant="context" label={`Actions for ${label}`}>
        <Button label="Open Mailbox" icon="folder" onPress={open} />
        <Button label="Mark All as Read" icon="envelope.open" disabled={!unread}
          onPress={() => dispatch({ type: "markRead", box })} />
      </Menu>
    </Action>
  </HStack>;
}

export function Sidebar({ state, dispatch, toggleSidebar }: Props) {
  const [expanded, setExpanded] = useState<string[]>([]);
  const toggle = (key: string) => setExpanded(old =>
    old.includes(key) ? old.filter(k => k !== key) : [...old, key]);
  const hasTrash = state.box.folder === "Trash" || state.messages.some(m => m.folder === "Trash");
  return <VStack width={211.5} grow spacing={0} material="sidebar"
    background={colors.sidebar} backgroundOpacity={0.88}>
    <HStack fill height={52} trailing={7.5}>
      <Spacer /><SidebarToggle onPress={toggleSidebar} />
    </HStack>
    <ScrollView fill grow spacing={0} insetX={10} align="leading">
      <Text size={11} weight="semibold" color={colors.section} leading={8} height={19} offsetY={-0.5}>Favorites</Text>
      {folderNames.map(folder => {
        if (folder === "Trash" && !hasTrash) return null;
        const open = expanded.includes(folder);
        return <Fragment key={folder}>
          <MailboxRow state={state} dispatch={dispatch} box={{ folder }} expanded={open}
            toggle={folder === "Flagged" ? undefined : () => toggle(folder)} />
          {open && accounts.map(account => <MailboxRow key={account} box={{ account, folder }}
            state={state} dispatch={dispatch} nested />)}
        </Fragment>;
      })}
      <VStack height={6} />
      {accounts.map(account => {
        const open = expanded.includes(account);
        return <Fragment key={account}>
          <Action label={account} onPress={() => toggle(account)} spacing={6} height={32} fill
            leading={8} trailing={9.5} color={colors.section}>
            <Text size={11} weight="semibold">{account}</Text>
            {open && <Symbol icon="chevron.down" weight="bold" symbolSize={8} />}
            <Spacer />
            <Text size={11} weight="bold">{state.messages.filter(m => m.account === account).length}</Text>
          </Action>
          {open && folderNames.filter(folder => folder !== "Flagged").map(folder =>
            <MailboxRow key={folder} state={state} dispatch={dispatch} box={{ folder, account }} />)}
        </Fragment>;
      })}
    </ScrollView>
    {state.pending > 0 && <Action label="Finish downloading messages" help="Load the remaining sample messages"
      onPress={() => dispatch({ type: "finishSync" })} bottom={16} top={10}>
      <VStack spacing={0}>
        <HStack spacing={0} width={156} height={6} background={colors.track} radius={3}>
          <HStack width={20} height={6} background={colors.blue} radius={3} /><Spacer />
        </HStack>
        <Text size={11} top={3} height={18}>Downloading Messages</Text>
        <Text size={10} weight="medium" color={colors.muted} height={12}>{state.pending} new messages</Text>
      </VStack>
    </Action>}
  </VStack>;
}

function MessageRow({ message: m, selected, onPress, last, dispatch }: {
  message: Message; selected: boolean; last: boolean; onPress: () => void; dispatch: Dispatch<MailEvent>;
}) {
  const muted = selected ? 0xd0eaff : colors.muted;
  const edit = (operation: Parameters<typeof rowEdit>[1]) => dispatch(rowEdit(m, operation));
  return <VStack height={80} spacing={0}>
    <Action label={m.subject || "(No Subject)"} onPress={onPress} selected={selected} width={380} height={79}
      radius={8} background={selected ? colors.blue : undefined} leading={8} trailing={10}
      spacing={6} alignY="top" color={selected ? 0xffffff : colors.primary}>
      <VStack width={14} height={79} alignY="top" top={12} spacing={5}>
        {m.unread && <HStack width={8} height={8} radius={4} background={selected ? 0xffffff : colors.blue} />}
        {m.flag && <Symbol icon="flag.fill" symbolSize={11} color={flags[m.flag]} />}
      </VStack>
      <VStack fill align="leading" spacing={1} top={8} alignY="top" height={79}>
        <HStack spacing={0} height={17} fill>
          <Text size={13} singleLine weight="semibold" tracking={0.2}>{correspondent(m)}</Text>
          <Spacer />
          <Text size={11} singleLine color={muted} leading={4} offsetY={0.5}>{m.folder} - {m.account}</Text>
          <Text size={11} singleLine color={muted} leading={10} offsetY={0.5}>{m.date}</Text>
        </HStack>
        <Text size={11} singleLine height={17} offsetY={-0.5}>{m.subject || "(No Subject)"}</Text>
      </VStack>
      <Menu variant="context" label="Message actions">
        <Button label={m.unread ? "Mark Message as Read" : "Mark Message as Unread"}
          icon={m.unread ? "envelope.open" : "envelope"}
          onPress={() => edit("read")} />
        <Button label={m.flag ? "Unflag Message" : "Flag Message"} icon={m.flag ? "flag.slash" : "flag"}
          onPress={() => edit("flag")} />
        <Divider />
        {m.folder !== "Inbox" && <Button label="Return to Inbox" icon="tray"
          onPress={() => edit("Inbox")} />}
        {m.folder !== "Archive" && <Button label="Archive Message" icon="archivebox"
          onPress={() => edit("Archive")} />}
        {m.folder !== "Trash" && <Button label="Move to Trash" icon="trash"
          onPress={() => edit("Trash")} />}
      </Menu>
    </Action>
    <HStack width={342} height={1} offsetX={9}
      background={last || selected ? undefined : colors.rule} />
  </VStack>;
}

const NativeMessages = nativeComponent(summaryList);
interface Messages {
  table: RefObject<NativeHandle<typeof summaryList> | null>;
  rows: Message[];
  selection?: number;
  select: (m: Message) => void;
  dispatch: Dispatch<MailEvent>;
}

function AppKitMessages({ table, rows, selection, select, dispatch }: Messages) {
  const committed = useRef<MailSnapshot | undefined>(undefined);
  const snapshot = mailSnapshot(rows, committed.current);
  useLayoutEffect(() => { committed.current = snapshot; });
  return <VStack fill grow top={14} spacing={0}>
    <NativeMessages ref={table} {...tableProps(snapshot, selection, select, dispatch)} />
  </VStack>;
}

export function MessageList({ state, dispatch, toggleSidebar, sidebar, rows, select, selection, table,
  native, toggleNative }: Props & Messages & { sidebar: boolean; native: boolean; toggleNative(): void }) {
  const unread = state.query || state.unreadOnly ? rows.filter(m => m.unread).length : unreadCount(state, state.box);
  const count = `${rows.length} message${rows.length === 1 ? "" : "s"}${unread ? `, ${unread} unread` : ""}`;
  return <VStack width={400} grow spacing={0} background={colors.content}>
    <HStack fill height={52} leading={sidebar ? 20 : 94} trailing={8} spacing={10}>
      {!sidebar && <SidebarToggle hidden onPress={toggleSidebar} />}
      <VStack align="leading" spacing={0}>
        <Text size={13} weight="bold" singleLine color={colors.title}>{title(state.box)}</Text>
        <Text size={11} singleLine color={colors.subtitle}>{count}</Text>
      </VStack>
      <Spacer />
      <HStack spacing={0} height={36} glass="capsule">
        <Action label="Filter" help="Show unread messages" width={38} height={36}
          selected={state.unreadOnly} shortcut="cmd+shift+l" onPress={() => dispatch({ type: "filter" })}>
          <Symbol icon={state.unreadOnly ? "line.3.horizontal.decrease.circle.fill" : "line.3.horizontal.decrease"}
            symbolSize={17} color={state.unreadOnly ? colors.blue : 0xffffff} />
        </Action>
        <Menu label="View Options" icon="ellipsis" symbolSize={16} width={36} height={36} variant="plain"
          offsetX={-1} offsetY={-0.5}>
          {(["Newest", "Oldest", "Sender"] as const).map(sort =>
            <Button key={sort} label={sort} selected={state.sort === sort} onPress={() => dispatch({ type: "sort", sort })} />)}
          <Divider />
          <Button label="Mark All as Read" icon="envelope.open" disabled={!unread}
            onPress={() => dispatch({ type: "markRead" })} />
          <Divider />
          <Button label="Use AppKit List" icon="tablecells" selected={native} onPress={toggleNative} />
          {native && <Button label="Focus Message List" icon="list.bullet" disabled={!rows.length}
            shortcut="cmd+l" onPress={() => table.current?.command("focus")} />}
          {native && <Button label="Show Selected Message" icon="scope"
            disabled={!rows.some(m => m.id === selection)}
            onPress={() => { if (selection) table.current?.command("reveal", selection); }} />}
        </Menu>
      </HStack>
    </HStack>
    {rows.length && native
      ? <AppKitMessages rows={rows} select={select} dispatch={dispatch} selection={selection} table={table} />
      : rows.length ? <List key={title(state.box) + state.query + state.unreadOnly + state.sort}
          data={rows} rowHeight={80} keyOf={m => m.id} fill grow top={14}>
          {(m, i) => <MessageRow message={m} dispatch={dispatch} selected={m.id === selection} last={i === rows.length - 1}
            onPress={() => select(m)} />}
        </List>
      : <Text size={14} weight="medium" color={colors.muted} fill grow bottom={52}>
          {state.query ? "No Results" : state.unreadOnly ? "No Unread Messages" : "No Messages"}
        </Text>}
  </VStack>;
}
