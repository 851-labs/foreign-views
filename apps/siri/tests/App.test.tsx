import { expect, test } from "bun:test";
import { startHotSession, withHotReload } from "@foreign-views/core";
import { mount } from "@foreign-views/react/testing";
import Siri from "../src/App";
import { filterHistory, initialThreads, mockReply, sendMessage, toggleEvent } from "../src/model";

function withSiri(run: (app: ReturnType<typeof mount>) => void) {
  const app = mount(<Siri />);
  try {
    run(app);
    expect(app.errors).toEqual([]);
    expect(app.nodes("web")).toHaveLength(0);
  } finally {
    app.unmount();
  }
}

test.skipIf(process.env.NODE_ENV === "production")("Siri keeps the selected thread and unsent draft through a development remount", () => {
  const stop = startHotSession();
  try {
    withSiri(app => {
      app.send("Grid", "press");
      app.send("New Conversation", "press");
      app.send("Ask Siri", "text", "Weather in Mothers Meadow?");
      app.send("Send", "press");
      app.send("Ask Siri", "text", "What should I pack?");
      withHotReload(() => app.render(<Siri key="replacement" />));
      expect(app.control("Grid").props.selected).toBe(true);
      expect(app.control("Open Weather in Mothers Meadow?").props.selected).toBe(true);
      expect(app.control("Ask Siri").props.text).toBe("What should I pack?");
      expect(app.labels()).toContain(mockReply("forecast").text);
      app.send("New Conversation", "press");
      expect(app.control("Ask Siri").props.text).toBe("");
      app.send("Open Weather in Mothers Meadow?", "press");
      expect(app.control("Ask Siri").props.text).toBe("What should I pack?");
    });
  } finally {
    stop();
  }
});

test("Siri opens the travel transcript and displays the same history as a grid or list", () => withSiri(app => {
  const transcript = app.nodes("scroll").find(n => n.props.scrollToEnd !== undefined)!;
  expect(transcript.props.scrollToEnd).toBe(5);
  expect(app.nodes("text").filter(n => n.props.tail === "trailing")).toHaveLength(5);
  expect(app.control("Open Directions to Meadow Dr").props.selected).toBe(true);
  expect(app.control("Display Mode").children.map(n => n.props.label)).toEqual(["Grid", "List"]);
  expect(app.control("List").props.selected).toBe(true);
  app.send("Grid", "press");
  expect(app.control("Grid").props.selected).toBe(true);
  expect(app.control("Open Find My iPhone").props.width).toBeLessThan(200);
  expect(app.nodes("scroll")).toContain(transcript);
  app.send("Open Find My iPhone", "press");
  expect(app.labels()).toContain("Show my demo phone on the map.");
  app.send("List", "press");
  expect(app.control("Open Find My iPhone").props.selected).toBe(true);
  expect(app.control("Open Find My iPhone").props.width).toBeGreaterThan(300);
  expect(app.nodes("image").every(n => String(n.props.source).startsWith("data:image/png;base64,"))).toBe(true);
}));

test("Siri searches inside replies, filters attachments and recovers from empty results", () => withSiri(app => {
  app.send("Search", "press");
  expect(app.control("Search Conversations").props.focusToken).toBeGreaterThan(0);
  app.send("Search Conversations", "text", "  PICNIC BLANKET ");
  expect(app.labels()).toContain("Directions to Meadow Dr");
  expect(app.labels()).not.toContain("GitHub Pull Request");
  app.send("With Images", "press");
  expect(app.labels()).toContain("No Conversations Found");
  app.send("Show All", "press");
  expect(app.labels()).toContain("GitHub Pull Request");
  app.send("Search", "press");
  app.send("Search Conversations", "text", "matcha");
  app.send("Search Conversations", "submit");
  expect(app.control("Open Matcha Spots in San Francisco").props.selected).toBe(true);
  expect(app.nodes("field")).toHaveLength(1);
}));

test("Siri keeps drafts per conversation and appends a local reply to the same scroll view", () => withSiri(app => {
  app.send("Ask Siri", "text", "directions");
  app.send("New Conversation", "press");
  expect(app.control("Ask Siri").props.text).toBe("");
  app.send("Ask Siri", "text", "   ");
  app.send("Ask Siri", "submit");
  expect(app.labels()).toContain("How can I help?");
  app.send("What’s the forecast tomorrow?", "press");
  expect(app.control("Ask Siri").props.text).toBe("What’s the forecast tomorrow?");
  app.send("Ask Siri", "submit");
  const transcript = app.nodes("scroll").find(n => n.props.scrollToEnd !== undefined)!;
  expect(transcript.props.scrollToEnd).toBe(1);
  expect(app.labels()).toContain(mockReply("forecast").text);
  app.send("Ask Siri", "text", "book club");
  app.send("Send", "press");
  expect(transcript.props.scrollToEnd).toBe(2);
  expect(app.nodes("scroll")).toContain(transcript);
  expect(app.control("Ask Siri").props.text).toBe("");
  app.send("Open Directions to Meadow Dr", "press");
  expect(app.control("Ask Siri").props.text).toBe("directions");
}));

test("Siri history context actions pin, unpin and confirm deletions", () => withSiri(app => {
  app.send("Open Find My iPhone", "press");
  const menu = () => app.control("Actions for Find My iPhone").children;
  app.send(menu()[0], "press");
  expect(app.labels()).toContain("Pinned");
  expect(menu()[0].props.label).toBe("Unpin");
  app.send(menu()[0], "press");
  expect(app.labels()).not.toContain("Pinned");
  app.send(menu()[2], "press");
  app.send("Cancel", "press");
  expect(app.labels()).toContain("Find My iPhone");
  app.send(menu()[2], "press");
  app.send("Delete", "press");
  expect(app.labels()).not.toContain("Find My iPhone");
  expect(app.nodes("action").filter(n => n.props.selected)).toHaveLength(1);
  expect(initialThreads.some(t => t.id === "find")).toBe(true);
}));

test("Siri simulates microphone and attachments entirely from local fixtures", () => withSiri(app => {
  app.send("New Conversation", "press");
  app.send("Microphone", "press");
  expect(app.labels()).toContain("Sample dictation · Microphone off");
  expect(app.control("Ask Siri").props.text).toContain("weather");
  app.send("Discard dictation", "press");
  expect(app.control("Ask Siri").props.text).toBe("");
  app.send("Meadow photo", "press");
  app.send("Remove Attachment", "press");
  expect(app.labels()).not.toContain("Meadow photo");
  app.send("Reading notes", "press");
  app.send("Send", "press");
  expect(app.labels()).toContain(mockReply("", "notes").text);
  app.send("Meadow photo", "press");
  app.send("Send", "press");
  expect(app.labels()).toContain(mockReply("", "meadow").text);
  app.send("Mothers Meadow", "press");
  app.send("Send", "press");
  app.send("Maps", "press");
  expect(app.labels()).toContain("40 minutes by transit · Sample route");
  app.send("Done", "press");
  expect(app.labels()).not.toContain("40 minutes by transit · Sample route");
}));

test("Siri can remove and restore mock events without mutating shared fixtures", () => withSiri(app => {
  app.send("Travel to Read in the Park", "press");
  app.send("Remove event", "press");
  expect(app.labels()).toContain("Removed");
  app.send("Travel to Read in the Park", "press");
  app.send("Restore event", "press");
  expect(app.labels()).not.toContain("Removed");

  const fresh = { id: "test", section: "Today", title: "", preview: "", turns: [], draft: "schedule a reading" };
  const saved = sendMessage(fresh);
  expect(filterHistory([saved], "With Events", "meadow")).toEqual([saved]);
  const changed = toggleEvent(saved, 0);
  expect(filterHistory([changed], "With Events", "")).toEqual([]);
  expect(saved.turns[0].event?.removed).toBeUndefined();
  expect(mockReply("calendar").event?.removed).toBeUndefined();
}));
