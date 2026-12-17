import { useLayoutEffect, useRef, useState, type Dispatch, type RefObject } from "react";
import type { NativeHandle } from "@foreign-views/core";
import { summaryList } from "@foreign-views/appkit";
import { mailSnapshot, rowEdit, tableProps, type MailSnapshot } from "./table";
import { nativeComponent } from "@foreign-views/react";
import { Sidebar, SidebarFooter, SidebarItem, SidebarSection } from "@foreign-views/appkit/react";
import {
  Action, Button, Divider, HStack, List, Menu, Spacer, Symbol, Text, VStack,
} from "@foreign-views/swiftui/react";
import {
  accounts, belongs, correspondent, flags, folderNames, folders, title, unreadCount,
  type Mailbox, type MailEvent, type MailState, type Message,
} from "./model";
import { colors } from "./controls";

type Props = { state: MailState; dispatch: Dispatch<MailEvent> };

export function Mailboxes({ state, dispatch, collapsed, onCollapsedChange }: Props & {
  collapsed: boolean; onCollapsedChange: (collapsed: boolean) => void;
}) {
  // A mailbox can appear in Favorites and again under its account.
  const [fromFavorites, setFromFavorites] = useState(true);
  const hasTrash = state.box.folder === "Trash" || state.messages.some(m => m.folder === "Trash");

  function mailbox(box: Mailbox, favorite: boolean): React.ReactElement {
    const { folder, account } = box;
    const selected = state.box.folder === folder && state.box.account === account &&
      (!account || favorite === fromFavorites);
    const unread = unreadCount(state, box);
    const count = folder === "Inbox" ? unread : folder === "Sent" ? 0
      : state.messages.filter(m => belongs(m, box)).length;
    const label = title(box);
    const open = () => {
      setFromFavorites(favorite);
      dispatch({ type: "open", box });
    };
    return <SidebarItem key={label} label={label} title={account ? favorite ? account : folder : label}
      icon={account && folder === "Inbox" ? "tray" : folders[folder].icon}
      selected={selected} badge={count ? String(count) : undefined} onPress={open}>
      <Menu variant="context" label={"Actions for " + label}>
        <Button label="Open Mailbox" icon="folder" onPress={open} />
        <Button label="Mark All as Read" icon="envelope.open" disabled={!unread}
          onPress={() => dispatch({ type: "markRead", box })} />
      </Menu>
      {!account && folder !== "Flagged" && accounts.map(account => mailbox({ account, folder }, true))}
    </SidebarItem>;
  }

  return <Sidebar width={212} minWidth={160} maxWidth={320} collapsed={collapsed} onCollapsedChange={onCollapsedChange}>
    <SidebarSection label="Favorites">
      {folderNames.filter(folder => folder !== "Trash" || hasTrash).map(folder => mailbox({ folder }, true))}
    </SidebarSection>
    {accounts.map(account =>
      <SidebarSection key={account} label={account} defaultExpanded={false}
        badge={String(state.messages.filter(m => m.account === account).length)}>
        {folderNames.filter(folder => folder !== "Flagged").map(folder => mailbox({ folder, account }, false))}
      </SidebarSection>)}
    {state.pending > 0 && <SidebarFooter height={66}>
      <Action label="Finish downloading messages" help="Load the remaining sample messages"
        onPress={() => dispatch({ type: "finishSync" })} bottom={16} top={10}>
        <VStack spacing={0}>
          <HStack spacing={0} width={156} height={6} background={colors.track} radius={3}>
            <HStack width={20} height={6} background={colors.blue} radius={3} /><Spacer />
          </HStack>
          <Text size={11} top={3} height={18} color={colors.primary}>Downloading Messages</Text>
          <Text size={10} weight="medium" color={colors.muted} height={12}>{state.pending} new messages</Text>
        </VStack>
      </Action>
    </SidebarFooter>}
  </Sidebar>;
}

function MessageRow({ message: m, selected, onPress, last, dispatch }: {
  message: Message; selected: boolean; last: boolean; onPress: () => void; dispatch: Dispatch<MailEvent>;
}) {
  const muted = selected ? 0xd0eaff : colors.muted;
  const edit = (operation: Parameters<typeof rowEdit>[1]) => dispatch(rowEdit(m, operation));
  return <VStack fill height={80} spacing={0} insetX={10}>
    <Action label={m.subject || "(No Subject)"} onPress={onPress} selected={selected} fill height={79}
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
    <VStack fill leading={28} trailing={10}>
      <HStack fill height={1} background={last || selected ? undefined : colors.rule} />
    </VStack>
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
  return <NativeMessages ref={table} {...tableProps(snapshot, selection, select, dispatch)} />;
}

export function MessageList({ state, dispatch, rows, select, selection, table, native }: Props & Messages & { native: boolean }) {
  return <VStack fill grow spacing={0} background={colors.content} top={14}>
    {rows.length && native
      ? <AppKitMessages rows={rows} select={select} dispatch={dispatch} selection={selection} table={table} />
      : rows.length ? <List key={title(state.box) + state.query + state.unreadOnly + state.sort}
          data={rows} rowHeight={80} keyOf={m => m.id} fill grow>
          {(m, i) => <MessageRow message={m} dispatch={dispatch} selected={m.id === selection} last={i === rows.length - 1}
            onPress={() => select(m)} />}
        </List>
      : <Text size={14} weight="medium" color={colors.muted} fill grow bottom={52}>
          {state.query ? "No Results" : state.unreadOnly ? "No Unread Messages" : "No Messages"}
        </Text>}
  </VStack>;
}
