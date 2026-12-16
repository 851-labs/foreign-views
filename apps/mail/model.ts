// All accounts, messages and delivery state live in this process.
export const accounts = ["Personal", "Work", "iCloud"] as const;
export const folders = {
  Inbox:   { title: "All Inboxes", icon: "tray.2" },
  Flagged: { title: "Flagged", icon: "flag" },
  Drafts:  { title: "All Drafts", icon: "doc" },
  Sent:    { title: "All Sent", icon: "paperplane" },
  Junk:    { title: "All Junk", icon: "xmark.bin" },
  Archive: { title: "All Archive", icon: "archivebox" },
  Trash:   { title: "All Trash", icon: "trash" },
};
export const folderNames = Object.keys(folders) as Folder[];
export const flags = {
  Red: 0xff453a, Orange: 0xff9f0a, Yellow: 0xffd60a, Green: 0x30d158,
  Blue: 0x0a84ff, Purple: 0xbf5af2, Gray: 0x98989d,
};
export type Flag = keyof typeof flags;
export type Account = typeof accounts[number];
export type Folder = keyof typeof folders;
export type Location = Exclude<Folder, "Flagged">;
export type Mailbox = { folder: Folder; account?: Account };
export type Message = {
  id: number; account: Account; folder: Location; unread: boolean; flag?: Flag;
  name: string; from: string; to: string; subject: string; body: string; date: string;
};
export type Draft = Pick<Message, "to" | "subject" | "body" | "account"> & { id?: number };
export type Sort = "Newest" | "Oldest" | "Sender";

export const address = (account: Account) => account.toLowerCase() + "@example.com";
export const title = ({ folder, account }: Mailbox) =>
  account ? `${folder} - ${account}` : folders[folder].title;
export const correspondent = (m: Message) =>
  m.folder === "Sent" || m.folder === "Drafts" ? m.to || "(No Recipient)" : m.name;

const samples = [
  ["Nina Park", "A new reading list", "I picked out a few books for our next meeting. Do you have a favorite?"],
  ["Casey Kim", "Design review notes", "Thanks for joining the review. Let’s keep the first layout for the next round."],
  ["Reese Morgan", "Saturday at the park", "Let’s meet by the fountain at ten. I’ll bring a picnic blanket and coffee."],
  ["Studio Weekly", "This week at the studio", "This week’s issue celebrates independent publishing and print design."],
  ["Jordan Ellis", "Photo proofs", "The proofs are ready. Let me know which one you’d like to use for the cover."],
  ["Devin Chen", "Next month’s schedule", "Can we move our meeting to Friday morning? The rest of the week is open."],
];

const shortDate = new Intl.DateTimeFormat("en-US", {
  year: "2-digit", month: "numeric", day: "numeric", timeZone: "UTC",
});

function sample(id: number, account: Account, folder: Location): Message {
  const [person, subject, body] = samples[id % samples.length];
  const email = person.toLowerCase().replace(" ", ".") + "@example.com";
  const outgoing = folder === "Sent" || folder === "Drafts";
  return {
    id, folder, account, subject: folder === "Junk" ? `${subject} · Issue ${id}` : subject,
    body, name: outgoing ? "Me" : person,
    from: outgoing ? address(account) : email, to: outgoing ? email : address(account),
    date: shortDate.format(Date.UTC(2026, 11, 15 - Math.ceil(id / 3))), unread: false,
  };
}

function initialMessages() {
  const messages: Message[] = [
    {
      ...sample(1, "Work", "Inbox"), name: "no-reply@example.com", from: "no-reply@example.com",
      unread: true, date: "8:01\u202fPM", subject: "Action Required to Keep Your Design Group Account Active",
      body: "Hello,\n\nYour studio workspace reservation expires on Friday. If you’ve already checked in this week, you’re all set.\n\nThank you,\nStudio Operations",
    },
    {
      ...sample(2, "Work", "Inbox"), name: "Robin Miller", from: "robin.miller@example.com",
      date: "2:27\u202fPM", subject: "Shoreline Platform - Resources for Designers",
      body: "Hi there,\n\nGreat meeting you yesterday. I’ve put the starter files, the sample library and the type specimens in the shared project folder.\n\nLet me know when you’re ready to review the first pass.\n\nRobin",
    },
  ];
  // Make the large mailboxes useful for exercising the SDK’s windowed list.
  const counts = {
    Personal: { Drafts: 1, Sent: 16, Junk: 88, Archive: 31 },
    Work: { Drafts: 1, Sent: 38, Junk: 380, Archive: 33 },
    iCloud: { Drafts: 0, Sent: 1, Junk: 0, Archive: 1 },
  };
  for (const account of accounts) {
    for (const [folder, count] of Object.entries(counts[account])) {
      for (let i = 0; i < count; i++) messages.push(sample(messages.length + 1, account, folder as Location));
    }
  }
  messages.find(m => m.folder === "Archive")!.flag = "Orange";
  return messages;
}

export function belongs(m: Message, box: Mailbox) {
  if (box.account && box.account !== m.account) return false;
  return box.folder === "Flagged" ? !!m.flag && m.folder !== "Trash" : box.folder === m.folder;
}

type Snapshot = {
  messages: Message[]; pending: number; pendingUnread: number; box: Mailbox; selected?: number;
  query: string; unreadOnly: boolean; sort: Sort;
};
export type MailState = Snapshot & { undo?: { label: string; previous: Snapshot } };
export function initialState(): MailState {
  return {
    messages: initialMessages(), pending: 143, pendingUnread: 3, box: { folder: "Inbox" },
    query: "", unreadOnly: false, sort: "Newest",
  };
}

function receivesPendingMail(box: Mailbox) {
  return box.folder === "Inbox" && (!box.account || box.account === "Work");
}

export function unreadCount(state: MailState, box: Mailbox) {
  // Like a partially synced inbox, unread headers are known before their bodies arrive.
  const pending = receivesPendingMail(box) ? state.pendingUnread : 0;
  return pending + state.messages.filter(m => m.unread && belongs(m, box)).length;
}

export function visible(state: MailState) {
  const query = state.query.trim().toLowerCase();
  const result = state.messages.filter(m => belongs(m, state.box)
    && (!state.unreadOnly || m.unread || m.id === state.selected)
    && (!query || [m.name, m.from, m.to, m.subject, m.body].some(t => t.toLowerCase().includes(query))));
  if (state.sort === "Oldest") result.reverse();
  if (state.sort === "Sender") result.sort((a, b) => correspondent(a).localeCompare(correspondent(b)));
  return result;
}

export function compose(account: Account, original?: Message, mode?: "Reply" | "Reply All" | "Forward"): Draft {
  if (!original) return { account, to: "", subject: "", body: "" };
  if (!mode) {
    const { id, account, to, subject, body } = original;
    return { id, account, to, subject, body };
  }
  const forward = mode === "Forward";
  const to = original.from === address(original.account) ? original.to : original.from;
  const prefix = forward ? "Fwd: " : "Re: ";
  const recipients = new Set([to]);
  if (mode === "Reply All" && original.from !== address(original.account)) {
    for (const email of original.to.split(",").map(s => s.trim())) {
      if (email && email !== address(original.account)) recipients.add(email);
    }
  }
  return {
    account: original.account, to: forward ? "" : [...recipients].join(", "),
    subject: original.subject.startsWith(prefix) ? original.subject : prefix + original.subject,
    body: `\n\nOn ${original.date}, ${original.from} wrote:\n${original.body.replace(/^/gm, "> ")}`,
  };
}

export type MailEvent =
  | { type: "open"; box: Mailbox }
  | { type: "search"; query: string }
  | { type: "sort"; sort: Sort }
  | { type: "select"; id: number }
  | { type: "filter" | "undo" | "finishSync" }
  | { type: "markRead"; box?: Mailbox }
  | { type: "edit"; id: number; changes: Partial<Pick<Message, "folder" | "unread" | "flag">>; label: string }
  | { type: "save"; draft: Draft; folder: "Drafts" | "Sent"; date: string };

export function reduceMail(state: MailState, event: MailEvent): MailState {
  const { messages, undo, ...rest } = state;
  function commit(label: string, changes: Partial<Snapshot>): MailState {
    return { ...state, ...changes, undo: { label, previous: { messages, ...rest } } };
  }
  switch (event.type) {
    case "open": return { ...state, box: event.box, query: "", unreadOnly: false, selected: undefined };
    case "search": return { ...state, query: event.query, selected: undefined };
    case "filter": return { ...state, unreadOnly: !state.unreadOnly, selected: undefined };
    case "sort": return { ...state, sort: event.sort };
    case "undo": return undo?.previous ?? state;
    case "select":
      return { ...state, selected: event.id, messages: messages.map(m =>
        m.id === event.id && m.unread ? { ...m, unread: false } : m) };
    case "markRead": {
      // A sidebar command targets the entire clicked mailbox. The toolbar follows the current search.
      const box = event.box ?? state.box;
      const targets = event.box ? messages.filter(m => belongs(m, box)) : visible(state);
      const ids = new Set(targets.filter(m => m.unread).map(m => m.id));
      const clearPending = (event.box !== undefined || !state.query) && receivesPendingMail(box);
      const pendingUnread = clearPending ? 0 : state.pendingUnread;
      if (!ids.size && pendingUnread === state.pendingUnread) return state;
      return commit("Marked as read", {
        messages: messages.map(m => ids.has(m.id) ? { ...m, unread: false } : m),
        pendingUnread,
        selected: !event.box && state.unreadOnly ? undefined : state.selected,
      });
    }
    case "edit": {
      const next = messages.map(m => m.id === event.id ? { ...m, ...event.changes } : m);
      const selected = next.find(m => m.id === state.selected);
      return commit(event.label, {
        messages: next, selected: selected && belongs(selected, state.box) ? selected.id : undefined,
      });
    }
    case "save": {
      const { draft, folder, date } = event;
      const message: Message = {
        ...draft, id: draft.id ?? Math.max(...messages.map(m => m.id)) + 1, folder,
        name: "Me", from: address(draft.account), date, unread: false,
      };
      return commit(folder === "Sent" ? "Sent locally" : "Draft saved", {
        messages: [message, ...messages.filter(m => m.id !== draft.id)], selected: undefined,
      });
    }
    case "finishSync": {
      if (!state.pending) return state;
      const max = Math.max(...messages.map(m => m.id));
      const incoming = Array.from({ length: state.pending }, (_, i) => ({
        ...sample(max + i + 1, "Work", "Inbox"), unread: i < state.pendingUnread,
      }));
      return { ...state, messages: [...messages, ...incoming], pending: 0, pendingUnread: 0, undo: undefined };
    }
  }
}
