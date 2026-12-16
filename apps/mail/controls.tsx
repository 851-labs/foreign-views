import { useState, type Dispatch } from "react";
import { Action, Button, Divider, HStack, Menu, Spacer, Symbol, TextField, ZStack } from "@foreign-views/react";
import { flags, type Flag, type Location, type MailEvent, type MailState, type Message } from "./model";

export const colors = {
  content: 0x232328, toolbar: 0x2b2b2f, toolbarRule: 0x323237, rule: 0x3d3d42,
  sidebar: 0x212131, sidebarSelection: 0x434351, sidebarRule: 0x41414d,
  title: 0xe8e8e9, primary: 0xddddde, section: 0x737380, subtitle: 0x909093,
  muted: 0x9c9c9e, empty: 0x59595d, icon: 0x00aeff, blue: 0x0091ff, track: 0x383844,
};

function Tool({ label, icon, onPress, width = 36, size = 17, glass, shortcut, color }: {
  label: string; icon: string; onPress: () => void; width?: number; size?: number;
  glass?: boolean; shortcut?: string; color?: number;
}) {
  return <Action label={label} help={label} width={width} height={36} onPress={onPress}
    glass={glass ? "capsule" : undefined} shortcut={shortcut}>
    <Symbol icon={icon} symbolSize={size} color={color} offsetY={-0.5} />
  </Action>;
}

export function SidebarToggle({ onPress, hidden }: { onPress: () => void; hidden?: boolean }) {
  return <Tool label={hidden ? "Show Sidebar" : "Hide Sidebar"} icon="sidebar.left"
    onPress={onPress} shortcut="cmd+ctrl+s" glass />;
}

function Search({ state, dispatch, focusList }: { state: MailState; dispatch: Dispatch<MailEvent>; focusList(): void }) {
  const [focus, setFocus] = useState(0);
  const search = (query: string) => dispatch({ type: "search", query });
  return <HStack minWidth={96} maxWidth={325} height={36} glass="capsule" insetX={10} spacing={6}>
    <Action label="Focus Search" help="Search this mailbox" shortcut="cmd+f" width={16} height={30}
      onPress={() => setFocus(f => f + 1)}>
      <Symbol icon="magnifyingglass" symbolSize={13} weight="medium" color={0xacacae} />
    </Action>
    <TextField label="Search" value={state.query} onChange={search} size={13} focusToken={focus}
      fill onSubmit={() => { setFocus(0); focusList(); }} />
    {state.query && <Action label="Clear Search" shortcut="escape" onPress={() => { search(""); setFocus(0); }}>
      <Symbol icon="xmark.circle.fill" symbolSize={13} color={colors.muted} />
    </Action>}
  </HStack>;
}

function Separator() {
  return <HStack width={1} height={20} background={0xffffff} opacity={0.2} />;
}

type Reply = "Reply" | "Reply All" | "Forward";
export type StartDraft = (mode?: Reply) => void;

export function Toolbar({ state, dispatch, message, start, focusList }: {
  state: MailState; dispatch: Dispatch<MailEvent>; message?: Message; start: StartDraft; focusList(): void;
}) {
  const [preferred, setPreferred] = useState<Flag>("Orange");
  const edit = (label: string, changes: Partial<Pick<Message, "folder" | "flag">>) => {
    if (message) dispatch({ type: "edit", id: message.id, label, changes });
  };
  const move = (folder: Location) => edit("Moved to " + folder, { folder });
  const flag = (flag?: Flag) => {
    if (flag) setPreferred(flag);
    edit(flag ? "Flagged" : "Flag removed", { flag });
  };
  const disabled = !message;
  const archived = message?.folder === "Archive";
  const junk = message?.folder === "Junk";
  const trash = message?.folder === "Trash";
  return <HStack fill height={52} insetX={8} spacing={0} background={colors.toolbar}>
    <Tool label="New Message" icon="square.and.pencil" shortcut="cmd+n" onPress={() => start()} glass />
    <Spacer />
    <HStack spacing={8} disabled={disabled} color={disabled ? 0xababb0 : 0xffffff}>
      <HStack spacing={0} glass="capsule" insetX={2}>
        <Tool label="Reply" icon="arrowshape.turn.up.left" width={35} shortcut="cmd+r" onPress={() => start("Reply")} />
        <Separator />
        <Tool label="Reply All" icon="arrowshape.turn.up.left.2" width={40} shortcut="cmd+shift+r" onPress={() => start("Reply All")} />
        <Separator />
        <Tool label="Forward" icon="arrowshape.turn.up.right" width={35} shortcut="cmd+shift+f" onPress={() => start("Forward")} />
      </HStack>
      <HStack spacing={0} glass="capsule" insetX={2}>
        <Tool label={archived ? "Unarchive" : "Archive"} icon={archived ? "tray" : "archivebox"}
          width={35} shortcut="cmd+ctrl+a" onPress={() => move(archived ? "Inbox" : "Archive")} />
        <Separator />
        <Tool label={trash ? "Restore" : "Delete"} icon={trash ? "arrow.uturn.backward" : "trash"} width={34}
          shortcut={trash ? undefined : "delete"} onPress={() => move(trash ? "Inbox" : "Trash")} />
        <Separator />
        <Tool label={junk ? "Not Junk" : "Junk"} icon={junk ? "tray" : "xmark.bin"} width={38}
          shortcut="cmd+shift+j" onPress={() => move(junk ? "Inbox" : "Junk")} />
      </HStack>
      <ZStack width={49} height={36} glass="capsule">
        <Symbol icon="chevron.down" symbolSize={10} weight="semibold" offsetX={12} />
        <Menu label="Move" help="Move to Mailbox" icon="folder" symbolSize={17} width={45} height={36}
          variant="plain" offsetX={-6}>
          {(["Inbox", "Archive", "Junk", "Trash"] as const).map(folder =>
            <Button key={folder} label={"Move to " + folder} disabled={folder === message?.folder}
              onPress={() => move(folder)} />)}
        </Menu>
      </ZStack>
      <HStack spacing={0} glass="capsule" insetX={2}>
        <Tool label={message?.flag ? "Unflag" : "Flag " + preferred} icon="flag.fill" width={34}
          color={message?.flag && flags[message.flag]} shortcut="cmd+shift+g"
          onPress={() => flag(message?.flag ? undefined : preferred)} />
        <Separator />
        <Menu label="Flag" icon="chevron.down" symbolSize={10} width={34} height={36} variant="plain">
          {(Object.keys(flags) as Flag[]).map(color =>
            <Button key={color} label={color} selected={message?.flag === color}
              onPress={() => flag(color)} />)}
          <Divider />
          <Button label="Clear Flag" disabled={!message?.flag} onPress={() => flag()} />
        </Menu>
      </HStack>
    </HStack>
    <Spacer />
    <Search state={state} dispatch={dispatch} focusList={focusList} />
  </HStack>;
}
