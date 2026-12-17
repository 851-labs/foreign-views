import { useState, type Dispatch, type RefObject } from "react";
import type { NativeHandle } from "@foreign-views/core";
import type { summaryList } from "@foreign-views/appkit";
import { Toolbar, ToolbarGroup } from "@foreign-views/appkit/react";
import { Button, Divider, Menu, Spacer, TextField } from "@foreign-views/swiftui/react";
import {
  flags, title, unreadCount, type Draft, type Flag, type Location, type MailEvent, type MailState, type Message,
} from "./model";

export const colors = {
  content: 0x232328, rule: 0x3d3d42, primary: 0xddddde, muted: 0x9c9c9e, empty: 0x59595d,
  icon: 0x00aeff, blue: 0x0091ff, track: 0x383844,
};

type Reply = "Reply" | "Reply All" | "Forward";
export type StartDraft = (mode?: Reply) => void;
type Table = RefObject<NativeHandle<typeof summaryList> | null>;

export function MailToolbar({ state, dispatch, rows, message, start, table, sidebar, toggleSidebar,
  native, toggleNative, draft, close, finish }: {
  state: MailState; dispatch: Dispatch<MailEvent>; message?: Message; rows: Message[]; start: StartDraft; table: Table;
  sidebar: boolean; toggleSidebar(): void; native: boolean; toggleNative(): void;
  draft?: Draft; close(): void; finish(folder: "Drafts" | "Sent"): void;
}) {
  const [preferred, setPreferred] = useState<Flag>("Orange");
  const selection = draft?.id ?? state.selected;
  const unread = state.query || state.unreadOnly ? rows.filter(m => m.unread).length : unreadCount(state, state.box);
  const count = rows.length + (rows.length === 1 ? " message" : " messages") + (unread ? ", " + unread + " unread" : "");
  const edit = (label: string, changes: Partial<Pick<Message, "folder" | "flag">>) => {
    if (message) dispatch({ type: "edit", id: message.id, label, changes });
  };
  const move = (folder: Location) => edit("Moved to " + folder, { folder });
  const flag = (flag?: Flag) => {
    if (flag) setPreferred(flag);
    edit(flag ? "Flagged" : "Flag removed", { flag });
  };
  const archived = message?.folder === "Archive";
  const junk = message?.folder === "Junk";
  const trash = message?.folder === "Trash";
  const focusList = () => table.current?.command("focus");

  return <Toolbar title={title(state.box)} subtitle={count}>
    <Spacer />
    <Button label={sidebar ? "Hide Sidebar" : "Show Sidebar"} icon="sidebar.left"
      shortcut="cmd+ctrl+s" onPress={toggleSidebar} />
    <Divider />
    <Spacer />
    <ToolbarGroup>
      <Button label="Filter" help="Show unread messages" selected={state.unreadOnly} shortcut="cmd+shift+l"
        icon={state.unreadOnly ? "line.3.horizontal.decrease.circle.fill" : "line.3.horizontal.decrease"}
        onPress={() => dispatch({ type: "filter" })} />
      <Menu label="View Options" icon="ellipsis">
        {(["Newest", "Oldest", "Sender"] as const).map(sort =>
          <Button key={sort} label={sort} selected={state.sort === sort} onPress={() => dispatch({ type: "sort", sort })} />)}
        <Divider />
        <Button label="Mark All as Read" icon="envelope.open" disabled={!unread}
          onPress={() => dispatch({ type: "markRead" })} />
        <Divider />
        <Button label="Use AppKit List" icon="tablecells" selected={native} onPress={toggleNative} />
        {native && <Button label="Focus Message List" icon="list.bullet" disabled={!rows.length}
          shortcut="cmd+l" onPress={focusList} />}
        {native && <Button label="Show Selected Message" icon="scope"
          disabled={!rows.some(m => m.id === selection)}
          onPress={() => { if (selection) table.current?.command("reveal", selection); }} />}
      </Menu>
    </ToolbarGroup>
    <Divider />
    {draft ? <>
      <Button label="Cancel" shortcut="escape" onPress={close} />
      <Spacer />
      <Button label="Save Draft" shortcut="cmd+s" onPress={() => finish("Drafts")} />
      <Button label="Send" icon="paperplane.fill" prominent shortcut="cmd+shift+d"
        disabled={!draft.to.trim()} onPress={() => finish("Sent")} />
    </> : <>
      <Button label="New Message" icon="square.and.pencil" shortcut="cmd+n" onPress={() => start()} />
      <Spacer />
      <ToolbarGroup disabled={!message}>
        <Button label="Reply" icon="arrowshape.turn.up.left" shortcut="cmd+r" onPress={() => start("Reply")} />
        <Button label="Reply All" icon="arrowshape.turn.up.left.2" shortcut="cmd+shift+r" onPress={() => start("Reply All")} />
        <Button label="Forward" icon="arrowshape.turn.up.right" shortcut="cmd+shift+f" onPress={() => start("Forward")} />
      </ToolbarGroup>
      <ToolbarGroup disabled={!message}>
        <Button label={archived ? "Unarchive" : "Archive"} icon={archived ? "tray" : "archivebox"}
          shortcut="cmd+ctrl+a" onPress={() => move(archived ? "Inbox" : "Archive")} />
        <Button label={trash ? "Restore" : "Delete"} icon={trash ? "arrow.uturn.backward" : "trash"}
          shortcut={trash ? undefined : "delete"} onPress={() => move(trash ? "Inbox" : "Trash")} />
        <Button label={junk ? "Not Junk" : "Junk"} icon={junk ? "tray" : "xmark.bin"}
          shortcut="cmd+shift+j" onPress={() => move(junk ? "Inbox" : "Junk")} />
      </ToolbarGroup>
      <Menu label="Move" help="Move to Mailbox" icon="folder" disabled={!message}>
        {(["Inbox", "Archive", "Junk", "Trash"] as const).map(folder =>
          <Button key={folder} label={"Move to " + folder} disabled={folder === message?.folder}
            onPress={() => move(folder)} />)}
      </Menu>
      <ToolbarGroup disabled={!message}>
        <Button label={message?.flag ? "Unflag" : "Flag " + preferred} icon="flag.fill" shortcut="cmd+shift+g"
          onPress={() => flag(message?.flag ? undefined : preferred)} />
        <Menu label="Flag" icon="chevron.down">
          {(Object.keys(flags) as Flag[]).map(color =>
            <Button key={color} label={color} selected={message?.flag === color} onPress={() => flag(color)} />)}
          <Divider />
          <Button label="Clear Flag" disabled={!message?.flag} onPress={() => flag()} />
        </Menu>
      </ToolbarGroup>
      <Spacer />
      <TextField label="Search" width={325} value={state.query} onChange={query => dispatch({ type: "search", query })}
        onSubmit={focusList} />
    </>}
  </Toolbar>;
}
