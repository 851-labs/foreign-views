import { useRef, useState, type Dispatch, type SetStateAction } from "react";
import {
  Action, Button, HStack, Menu, ScrollView, Spacer, Symbol, Text, TextField,
  VStack, ZStack, useHotState, type WindowOptions,
} from "@foreign-views/react";
import type { NativeHandle } from "@foreign-views/core";
import { MailTable, requiredViews } from "./foreign-views.generated";
import { Sidebar, MessageList } from "./Mailboxes";
import { colors, Toolbar, type StartDraft } from "./controls";
import {
  accounts, address, compose, flags, initialState, reduceMail, visible,
  type Draft, type MailEvent, type Message,
} from "./model";

export const windowOptions = {
  title: "Mail", width: 1512, height: 949, minWidth: 1160, minHeight: 540,
  appearance: "dark", background: colors.content, trafficLights: "inset", requires: requiredViews,
} satisfies WindowOptions;

function Reader({ message: m, dispatch }: { message: Message; dispatch: Dispatch<MailEvent> }) {
  const mark = m.unread ? "Mark as Read" : "Mark as Unread";
  return <ScrollView key={m.id} fill grow spacing={18} insetX={28} top={26} bottom={84} align="leading">
    <HStack fill spacing={12} alignY="top">
      <Text size={16} weight="semibold" width={44} height={44} background={0x737584} radius={22}>
        {m.name.split(" ").map(part => part[0]).slice(0, 2).join("").toUpperCase()}
      </Text>
      <VStack align="leading" fill spacing={4}>
        <HStack fill spacing={8}>
          <Text size={15} weight="bold" selectable>{m.name}</Text>
          {m.flag && <Symbol icon="flag.fill" symbolSize={13} color={flags[m.flag]} />}
          <Spacer />
          <Text size={12} color={colors.muted}>{m.date}</Text>
        </HStack>
        <Text size={14} weight="medium" selectable>{m.subject || "(No Subject)"}</Text>
        <Text size={12} color={colors.muted} selectable>From: {m.from}</Text>
        <Text size={12} color={colors.muted} selectable>To: {m.to}</Text>
      </VStack>
      <Action label={mark} help={mark} shortcut="cmd+shift+u" width={30} height={30} glass="capsule"
        onPress={() => dispatch({ type: "edit", id: m.id, label: m.unread ? "Marked as read" : "Marked as unread",
          changes: { unread: !m.unread } })}>
        <Symbol icon={m.unread ? "envelope.open" : "envelope"} />
      </Action>
    </HStack>
    <HStack fill background={colors.rule} height={1} />
    <Text size={14} selectable lineSpacing={3} color={colors.primary}>{m.body}</Text>
  </ScrollView>;
}

function save(draft: Draft, folder: "Drafts" | "Sent"): MailEvent {
  const date = new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return { type: "save", draft, folder, date };
}

function Editor({ draft, change, close, dispatch }: {
  draft: Draft; change: Dispatch<SetStateAction<Draft | undefined>>; close: () => void; dispatch: Dispatch<MailEvent>;
}) {
  const [focus, setFocus] = useState<"to" | "subject" | "body">(draft.to ? "body" : "to");
  function update(fields: Partial<Draft>) {
    change(old => old && { ...old, ...fields });
  }
  function finish(folder: "Drafts" | "Sent") {
    dispatch(save(draft, folder));
    close();
  }
  return <VStack fill grow spacing={0}>
    <HStack height={52} fill insetX={12} spacing={12} background={colors.toolbar}>
      <Button label="Cancel" variant="glass" shortcut="escape" onPress={close} />
      <Spacer />
      <Text size={13} weight="semibold" singleLine>{draft.id ? "Draft" : "New Message"}</Text>
      <Spacer />
      <Button label="Save Draft" variant="glass" shortcut="cmd+s" onPress={() => finish("Drafts")} />
      <Button label="Send" prominent variant="glass" shortcut="cmd+shift+d"
        disabled={!draft.to.trim()} onPress={() => finish("Sent")} />
    </HStack>
    <VStack fill grow insetX={20} spacing={0}>
      <HStack fill height={38} spacing={6}>
        <Text size={13} color={colors.muted}>From:</Text>
        <Menu label={address(draft.account)} variant="borderless">
          {accounts.map(account => <Button key={account} label={address(account)}
            selected={account === draft.account} onPress={() => update({ account })} />)}
        </Menu>
        <Spacer />
      </HStack>
      {(["to", "subject"] as const).map(field => {
        const label = field === "to" ? "To" : "Subject";
        return <VStack spacing={0} key={field}>
          <HStack fill height={1} background={colors.rule} />
          <HStack fill height={38} spacing={8}>
            <Text size={13} color={colors.muted}>{label}:</Text>
            <TextField label={label} value={draft[field]} fill focusToken={focus === field ? 1 : 0}
              onSubmit={() => setFocus(field === "to" ? "subject" : "body")}
              onChange={text => update({ [field]: text })} />
          </HStack>
        </VStack>;
      })}
      <HStack fill height={1} background={colors.rule} />
      <TextField label="Message" value={draft.body} size={14} focusToken={focus === "body" ? 1 : 0}
        multiline fill grow top={14} onChange={body => update({ body })} />
      <Text size={11} color={colors.muted} top={10} bottom={14}>Demo mailbox · Messages stay on this device</Text>
    </VStack>
  </VStack>;
}

export default function Mail() {
  // Preserve both the local mailbox and the active editor. A draft can
  // refer to a message created since the development session started.
  const [state, setState] = useHotState("mail.box", initialState);
  const table = useRef<NativeHandle<typeof MailTable>>(null);
  const [native, setNative] = useHotState("mail.table", () => globalThis.process?.env?.FOREIGN_VIEWS_MAIL_TABLE === "1");
  const [sidebar, showSidebar] = useHotState("mail.sidebar", true);
  const [draft, editDraft] = useHotState<Draft | undefined>("mail.draft", undefined);
  function dispatch(event: MailEvent) {
    setState(current => reduceMail(current, event));
  }
  const message = state.messages.find(m => m.id === state.selected);
  const rows = visible(state);
  const shared = { state, dispatch, toggleSidebar: () => showSidebar(s => !s) };
  const start: StartDraft = mode => editDraft(compose(state.box.account ?? "Work", mode ? message : undefined, mode));
  function select(m: Message) {
    if (draft?.id === m.id) return;
    if (draft && (draft.to || draft.subject || draft.body)) dispatch(save(draft, "Drafts"));
    editDraft(m.folder === "Drafts" ? compose(m.account, m) : undefined);
    if (m.folder !== "Drafts") dispatch({ type: "select", id: m.id });
  }
  return <HStack fill grow spacing={0} color={0xffffff}>
    {sidebar && <Sidebar {...shared} />}
    {sidebar && <VStack width={0.5} grow background={colors.sidebarRule} />}
    <MessageList {...shared} sidebar={sidebar} rows={rows} select={select} table={table}
      selection={draft?.id ?? state.selected} native={native} toggleNative={() => setNative(v => !v)} />
    <VStack width={1} grow background={colors.rule} />
    {draft
      ? <Editor key={draft.id ?? "new"} draft={draft} change={editDraft} close={() => editDraft(undefined)} dispatch={dispatch} />
      : <ZStack fill grow alignY="bottom" background={colors.content}>
          <VStack fill grow spacing={0}>
            <Toolbar state={state} dispatch={dispatch} message={message} start={start}
              focusList={() => table.current?.command("focus")} />
            <HStack fill height={0.5} background={colors.toolbarRule} />
            {message
              ? <Reader message={message} dispatch={dispatch} />
              : <Text fill grow size={28} weight="light" tracking={0.6}
                  color={colors.empty} bottom={52.5}>No Message Selected</Text>}
          </VStack>
          {state.undo && <HStack bottom={18}>
            <HStack glass="capsule" insetX={16} height={36} spacing={14}>
              <Text size={12}>{state.undo.label}</Text>
              <Action label="Undo" shortcut="cmd+z" onPress={() => dispatch({ type: "undo" })}>
                <Text size={12} weight="semibold" color={colors.icon}>Undo</Text>
              </Action>
            </HStack>
          </HStack>}
        </ZStack>}
  </HStack>;
}
