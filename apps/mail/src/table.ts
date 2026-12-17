import { correspondent, flags, type Message, type MailEvent } from "./model";
import { packSummaryMarks, packSummaryRows, type SummaryAction, type SummaryListProps } from "@foreign-views/appkit";

export interface MailSnapshot {
  readonly rows: readonly Message[];
  readonly data: Uint8Array;
  readonly revision: number;
  readonly marks: string;
}

// Only the lines the table draws cross the bridge. The reader owns the bodies.
function record(message: Message) {
  const { id, subject, date, folder, account } = message;
  return { id, title: correspondent(message), subtitle: subject || "(No Subject)",
    detail: folder + " - " + account, trailing: date, group: folder };
}

function sameLine(a: Message, b: Message) {
  return a === b || (a.id === b.id && a.subject === b.subject && a.date === b.date &&
    a.account === b.account && a.folder === b.folder && correspondent(a) === correspondent(b));
}

export function mailSnapshot(rows: readonly Message[], previous?: MailSnapshot): MailSnapshot {
  const same = previous && rows.length === previous.rows.length && rows.every((m, i) => sameLine(m, previous.rows[i]));
  const marks = [];
  for (const m of rows) if (m.unread || m.flag)
    marks.push({ id: m.id, unread: m.unread, flag: m.flag && flags[m.flag] });
  return {
    rows,
    data: same ? previous.data : packSummaryRows(rows.map(record)),
    revision: same ? previous.revision : (previous?.revision ?? 0) + 1,
    marks: packSummaryMarks(marks),
  };
}

type Operation = "read" | "flag" | "Inbox" | "Archive" | "Trash";
export function rowEdit(message: Message, operation: Operation): MailEvent {
  const { id, unread, flag } = message;
  if (operation === "read") return { type: "edit", id,
    label: unread ? "Marked as read" : "Marked as unread", changes: { unread: !unread } };
  if (operation === "flag") return { type: "edit", id,
    label: flag ? "Flag removed" : "Flagged", changes: { flag: flag ? undefined : "Orange" } };
  return { type: "edit", id, label: "Moved to " + operation, changes: { folder: operation } };
}

const actions = [
  { id: "read", label: "Mark Message as Read", icon: "envelope.open", ifUnread: true },
  { id: "read", label: "Mark Message as Unread", icon: "envelope", ifUnread: false },
  { id: "flag", label: "Unflag Message", icon: "flag.slash", ifFlagged: true },
  { id: "flag", label: "Flag Message", icon: "flag", ifFlagged: false },
  { id: "Inbox", label: "Return to Inbox", icon: "tray", exceptGroup: "Inbox", separatorBefore: true },
  { id: "Archive", label: "Archive Message", icon: "archivebox", exceptGroup: "Archive" },
  { id: "Trash", label: "Move to Trash", icon: "trash", exceptGroup: "Trash" },
] as const satisfies readonly (SummaryAction & { id: Operation })[];

export function tableProps(snapshot: MailSnapshot, selection: number | undefined,
  select: (message: Message) => void, dispatch: (event: MailEvent) => void): SummaryListProps {
  const { data, revision, rows, marks } = snapshot;
  return {
    data, revision, marks, selection, actions, label: "Messages", layout: { fill: true, grow: true },
    onSelect(id) {
      const message = rows.find(m => m.id === id);
      if (message) select(message);
    },
    onAction({ id, action }) {
      const message = rows.find(m => m.id === id);
      const command = actions.find(a => a.id === action);
      if (message && command) dispatch(rowEdit(message, command.id));
    },
  };
}
