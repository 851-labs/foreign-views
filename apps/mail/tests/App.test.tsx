import { expect, test } from "bun:test";
import { startHotSession, withHotReload, type Instance } from "@foreign-views/core";
import Mail from "../src/App";
import { accounts, compose, initialState, reduceMail, unreadCount, visible } from "../src/model";
import { mount } from "@foreign-views/react/testing";

const [first, second] = visible(initialState());

function menuItem(menu: Instance, label: string) {
  const item = menu.children.find(child => child.kind === "button" && child.props.label === label);
  if (!item) throw Error(`Missing ${label} in ${menu.props.label}`);
  return item;
}

test("Mail starts with synthetic accounts, pending headers and no selection", () => {
  const state = initialState();
  expect(accounts.map(account => state.messages.filter(m => m.account === account).length)).toEqual([136, 454, 2]);
  expect(state.messages.every(m => [m.from, m.to].every(address => address.endsWith("@example.com")))).toBe(true);
  expect(state.selected).toBeUndefined();
  expect(unreadCount(state, state.box)).toBe(4);
  expect(visible(state)).toHaveLength(2);
  const synced = reduceMail(state, { type: "finishSync" });
  expect(visible(synced)).toHaveLength(145);
  expect(unreadCount(synced, state.box)).toBe(4);
  expect(reduceMail(synced, { type: "finishSync" })).toBe(synced);
  expect(new Set(synced.messages.map(m => m.id)).size).toBe(synced.messages.length);
  const marked = reduceMail(state, { type: "markRead" });
  expect(unreadCount(reduceMail(marked, { type: "finishSync" }), marked.box)).toBe(0);
});

test("Mail filters, searches, sorts and pages large mailboxes natively", () => {
  const app = mount(<Mail />);
  try {
    expect(app.nodes("web")).toHaveLength(0);
    expect(app.nodes("toolbar")[0].props.subtitle).toBe("2 messages, 4 unread");
    expect(app.labels()).toContain("No Message Selected");
    app.send("Hide Sidebar", "press");
    const sidebar = app.nodes("sidebar")[0];
    expect(sidebar.props.collapsed).toBeTrue();
    expect(app.control("Favorites").kind).toBe("sidebarSection");
    app.send("Show Sidebar", "press");
    expect(sidebar.props.collapsed).toBeFalse();
    app.send(sidebar, "toggle", true);
    expect(app.control("Show Sidebar").kind).toBe("button");
    app.send(sidebar, "toggle", false);
    expect(app.control("Work").props.defaultExpanded).toBeFalse();
    app.send("Inbox - Work", "press");
    app.send("Oldest", "press");
    expect(app.labels().indexOf(second.name)).toBeLessThan(app.labels().indexOf(first.name));
    app.send("Filter", "press");
    expect(app.labels()).not.toContain(second.name);
    app.send("Filter", "press");
    expect(app.control("Search").parent?.kind).toBe("toolbar");
    app.send("Search", "text", "MILLER");
    expect(app.labels()).not.toContain(first.name);
    expect(app.labels()).toContain(second.name);
    app.send("Search", "text", "not present");
    expect(app.labels()).toContain("No Results");
    app.send("Search", "text", "");
    app.send("All Junk", "press");
    const list = app.nodes("list")[0];
    expect(list.props.itemCount).toBe(468);
    expect(list.children).toHaveLength(64);
    app.send(list, "range", 404, 64);
    expect(list.props.first).toBe(404);
    expect(list.children).toHaveLength(64);
    expect(app.control("Inbox - iCloud").parent).toBe(app.control("All Inboxes"));
    app.send("Inbox - iCloud", "press");
    expect(app.labels()).toContain("No Messages");
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});

test("Mailbox menus open the clicked folder and mark a different inbox without changing the reader", () => {
  const app = mount(<Mail />);
  try {
    expect(app.control("Personal").kind).toBe("sidebarSection");
    const archive = app.control("Actions for Archive - Personal");
    expect(archive.props.variant).toBe("context");
    expect(app.control("Archive - Personal").children).toContain(archive);
    expect(menuItem(archive, "Mark All as Read").props.disabled).toBeTrue();
    app.send(menuItem(archive, "Open Mailbox"), "press");
    expect(app.control("Archive - Personal").props.selected).toBeTrue();
    expect(app.nodes("toolbar")[0].props.subtitle).toBe("31 messages");

    const message = visible({ ...initialState(), box: { folder: "Archive", account: "Personal" } })[0];
    app.send("Search", "text", message.name);
    app.send(message.subject, "press");
    expect(app.labels()).toContain(message.body);
    expect(app.control("Inbox - iCloud").parent).toBe(app.control("All Inboxes"));
    const nested = app.control("Actions for Inbox - Work");
    const all = app.control("Actions for All Inboxes");
    const mark = menuItem(nested, "Mark All as Read");
    expect(mark.props.disabled).toBeFalse();
    app.send(mark, "press");
    expect(app.control("Archive - Personal").props.selected).toBeTrue();
    expect(app.control("Search").props.text).toBe(message.name);
    expect(app.labels()).toContain(message.body);
    expect(mark.props.disabled).toBeTrue();
    expect(menuItem(all, "Mark All as Read").props.disabled).toBeTrue();
    app.send("Undo", "press");
    expect(mark.props.disabled).toBeFalse();
    expect(app.labels()).toContain(message.body);
    app.send(menuItem(all, "Open Mailbox"), "press");
    expect(app.nodes("toolbar")[0].props.subtitle).toBe("2 messages, 4 unread");
    app.send(menuItem(all, "Mark All as Read"), "press");
    expect(app.nodes("toolbar")[0].props.subtitle).toBe("2 messages");
    app.send("Finish downloading messages", "press");
    expect(app.nodes("toolbar")[0].props.subtitle).toBe("145 messages");
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});

test("Marking a mailbox read respects its account and keeps the undo snapshot on a second request", () => {
  const state = initialState();
  state.messages.push({ ...first, id: 1000, account: "Personal" });
  const personal = { type: "markRead", box: { folder: "Inbox", account: "Personal" } } as const;
  const next = reduceMail(state, personal);
  expect(unreadCount(next, personal.box)).toBe(0);
  expect(unreadCount(next, { folder: "Inbox", account: "Work" })).toBe(4);
  expect(reduceMail(next, personal)).toBe(next);
  expect(reduceMail(next, { type: "undo" })).toEqual(state);
});

test("The toolbar marks search results while the mailbox menu also covers pending headers", () => {
  const app = mount(<Mail />);
  try {
    app.send("Search", "text", first.from);
    const toolbar = menuItem(app.control("View Options"), "Mark All as Read");
    const mailbox = menuItem(app.control("Actions for All Inboxes"), "Mark All as Read");
    app.send(toolbar, "press");
    expect(toolbar.props.disabled).toBeTrue();
    expect(mailbox.props.disabled).toBeFalse();
    app.send(mailbox, "press");
    expect(mailbox.props.disabled).toBeTrue();
    expect(app.control("Search").props.text).toBe(first.from);
    app.send("Search", "text", "");
    expect(app.nodes("toolbar")[0].props.subtitle).toBe("2 messages");
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});

test("Mail reads, flags, moves, restores and undoes without changing external state", () => {
  const app = mount(<Mail />);
  try {
    app.send(first.subject, "press");
    expect(app.labels()).toContain(first.body);
    expect(app.nodes("toolbar")[0].props.subtitle).toBe("2 messages, 3 unread");
    app.send("Mark as Unread", "press");
    expect(app.nodes("toolbar")[0].props.subtitle).toBe("2 messages, 4 unread");
    app.send("Blue", "press");
    app.send("Flagged", "press");
    expect(app.labels()).toContain(first.subject);
    app.send(first.subject, "press");
    app.send("Unflag", "press");
    expect(app.labels()).not.toContain(first.subject);
    app.send("All Inboxes", "press");
    app.send(first.subject, "press");
    app.send("Archive", "press");
    expect(app.labels()).not.toContain(first.subject);
    app.send("Undo", "press");
    expect(app.labels()).toContain(first.body);
    app.send("Delete", "press");
    app.send("All Trash", "press");
    app.send(first.subject, "press");
    app.send("Restore", "press");
    app.send("All Inboxes", "press");
    app.send("Archive Message", "press"); // context menu can act without selection
    expect(app.labels()).not.toContain(first.subject);
    app.send("Undo", "press");
    expect(app.labels()).toContain(first.subject);
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});

test("Mail editor saves, reopens and sends a draft to local Sent only", () => {
  const app = mount(<Mail />);
  try {
    app.send("New Message", "press");
    expect(app.control("Send").props.disabled).toBe(true);
    app.send("To", "text", "friend@example.com");
    app.send("To", "submit");
    app.send("Subject", "text", "Next weekend");
    app.send("Subject", "submit");
    app.send("Message", "text", "Hi!\n\nIs Saturday good for you?");
    app.send("Save Draft", "press");
    app.send("All Drafts", "press");
    expect(app.nodes("toolbar")[0].props.subtitle).toBe("3 messages");
    app.send("Next weekend", "press");
    expect(app.control("Message").props.text).toContain("Saturday");
    expect(app.control("To").props.text).toBe("friend@example.com");
    app.send("Send", "press");
    expect(app.nodes("toolbar")[0].props.subtitle).toBe("2 messages");
    expect(app.labels()).not.toContain("Next weekend");
    app.send("All Sent", "press");
    app.send("Next weekend", "press");
    expect(app.labels()).toContain("Hi!\n\nIs Saturday good for you?");
    app.send("Forward", "press");
    expect(app.control("To").props.text).toBe("");
    expect(app.control("Subject").props.text).toBe("Fwd: Next weekend");
    app.send("Cancel", "press");
    app.send("All Inboxes", "press");
    app.send(second.subject, "press");
    app.send("Reply", "press");
    expect(app.control("To").props.text).toBe(second.from);
    expect(app.control("Subject").props.text).toBe("Re: " + second.subject);
    expect(app.control("Message").props.text).toContain("> Hi there,");
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});

test("Reply All excludes the active account and does not duplicate recipients", () => {
  const message = { ...second, to: "work@example.com, pal@example.com, pal@example.com" };
  expect(compose("Work", message, "Reply All").to).toBe(second.from + ", pal@example.com");
});

test("Switching messages preserves unfinished mail and cancellation discards only the edit", () => {
  const app = mount(<Mail />);
  try {
    expect(app.control("New Message").props.shortcut).toBe("cmd+n");
    app.send("New Message", "press");
    app.send("Subject", "text", "A work in progress");
    app.send("Message", "text", "Not finished yet.");
    app.send(first.subject, "press");
    expect(app.labels()).toContain(first.body);
    app.send("All Drafts", "press");
    app.send("A work in progress", "press");
    expect(app.control("Message").props.text).toBe("Not finished yet.");
    app.send("Subject", "text", "Discard this change");
    app.send("Cancel", "press");
    expect(app.labels()).toContain("A work in progress");
    expect(app.labels()).not.toContain("Discard this change");
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});

test("Finishing the local download keeps pending header counts consistent with the filter", () => {
  const app = mount(<Mail />);
  try {
    app.send("Finish downloading messages", "press");
    expect(app.nodes("toolbar")[0].props.subtitle).toBe("145 messages, 4 unread");
    expect(app.labels()).not.toContain("Downloading Messages");
    app.send("Filter", "press");
    expect(app.nodes("list")[0].props.itemCount).toBe(4);
    app.send(menuItem(app.control("View Options"), "Mark All as Read"), "press");
    expect(app.labels()).toContain("No Unread Messages");
    app.send("Undo", "press");
    expect(app.nodes("list")[0].props.itemCount).toBe(4);
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});

test.skipIf(process.env.NODE_ENV === "production")("Mail preserves an unsaved edit and its draft ID through a hot remount", () => {
  const stop = startHotSession();
  const app = mount(<Mail />);
  try {
    app.send("New Message", "press");
    app.send("To", "text", "friend@example.com");
    app.send("Subject", "text", "Book club");
    app.send("Save Draft", "press");
    app.send("All Drafts", "press");
    app.send("Book club", "press");
    app.send("Message", "text", "Do you have the new reading list?");
    const original = app.control("Message");
    withHotReload(() => app.render(<Mail key="remount" />));
    expect(app.control("Message").id).not.toBe(original.id);
    expect(app.control("Message").props.text).toBe("Do you have the new reading list?");
    expect(app.control("To").props.text).toBe("friend@example.com");
    app.send("Save Draft", "press");
    expect(app.nodes("toolbar")[0].props.subtitle).toBe("3 messages");
    app.send("Book club", "press");
    expect(app.control("Message").props.text).toBe("Do you have the new reading list?");
    app.render(<Mail key="fresh" />);
    expect(app.labels()).toContain("No Message Selected");
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); stop(); }
});
