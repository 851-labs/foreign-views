import { correspondent, flags, type Message, type MailEvent } from "./model";
import type { MailTableProps } from "./foreign-views.generated";

const encoder = new TextEncoder();
export interface MailSnapshot {
  readonly rows: readonly Message[];
  readonly data: Uint8Array;
  readonly revision: number;
  readonly marks: string;
}

// Only the lines the table draws cross the bridge. The reader owns the bodies.
function record(message: Message) {
  const { id, subject, date, folder, account } = message;
  return { id, subject: subject || "(No Subject)", date, folder, account, sender: correspondent(message) };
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
    data: same ? previous.data : encoder.encode(JSON.stringify(rows.map(record))),
    revision: same ? previous.revision : (previous?.revision ?? 0) + 1,
    marks: JSON.stringify(marks),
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

export function tableProps(snapshot: MailSnapshot, selection: number | undefined,
  select: (message: Message) => void, dispatch: (event: MailEvent) => void): MailTableProps {
  const { data, revision, rows, marks } = snapshot;
  const act = (operation?: Operation) => (id: number) => {
    const message = rows.find(m => m.id === id);
    if (!message) return;
    if (operation) dispatch(rowEdit(message, operation));
    else select(message);
  };
  return {
    data, revision, marks, selection, layout: { fill: true, grow: true },
    onSelect: act(), onToggleRead: act("read"), onToggleFlag: act("flag"),
    onInbox: act("Inbox"), onArchive: act("Archive"), onTrash: act("Trash"),
  };
}
