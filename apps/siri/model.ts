// This demo has no accounts, AI service, device permissions, or persistent history.
// Attachments and replies are bundled fixtures. All edits live in the React root.
export const attachments = {
  meadow: { name: "Meadow photo", icon: "photo" },
  notes: { name: "Reading notes", icon: "doc.text" },
  place: { name: "Mothers Meadow", icon: "mappin.and.ellipse" },
} as const;
export type Attachment = keyof typeof attachments;
export type EventCard = {
  title: string;
  day: string;
  when: string;
  location: string;
  removed?: boolean;
};
export type Answer = { text: string; event?: EventCard; maps?: boolean };
export type Turn = Answer & { question: string; attachment?: Attachment };
export type Thread = {
  id: string;
  section: string;
  pinned?: boolean;
  title: string;
  preview: string;
  turns: Turn[];
  thumbnail?: "meadow" | "code";
  draft?: string;
  attachment?: Attachment;
};

const day = "Saturday, September 19";
const location = "Mothers Meadow, San Francisco";
const reading: EventCard = { title: "Read in the Park", day, location, when: "Sep 19, 2:00 – 3:30 PM" };
const travel: EventCard = { title: "Travel to Read in the Park", day, location, when: "Sep 19, 12:50 – 2:00 PM" };
const forecast = "Tomorrow in San Francisco, it is expected to be partly cloudy with a high of 21°C (70°F) and a low of 14°C (57°F).";
const picnic = forecast + " Since you’ll be at Mothers Meadow, you should dress in layers and bring a jacket as it can get breezy. Don’t forget to bring a picnic blanket and your current book!\n\nThe event includes quiet reading followed by small-group conversations, so comfortable outdoor seating is highly recommended.";

const park: Turn[] = [
  {
    question: "What’s the weather going to be like for the book club tomorrow?",
    text: forecast,
  },
  {
    question: "Put the quiet reading meetup at Mothers Meadow on my calendar for two.",
    text: "I’ve added a reading meetup in Golden Gate Park for tomorrow afternoon.",
    event: reading,
  },
  {
    question: "And then can you also add the transportation thing to the calendar so I leave half an hour earlier or however much I need based on my current location",
    text: 'Based on your current location, it will take about 40 minutes to get to Mothers Meadow by transit. I\'ve added a "Travel to Read in the Park" event to your calendar from 12:50 PM to 2:00 PM, which includes your requested 30-minute buffer.',
    event: travel,
    maps: true,
  },
  {
    question: "OK hold up hold up can you open Apple Maps with the location where I need to go",
    text: "Getting directions to Meadow Dr…",
  },
  {
    question: "Any tips for I should dress up tomorrow and what to bring with me",
    text: picnic,
  },
];

function example(id: string, title: string, question: string, text: string, thumbnail?: Thread["thumbnail"]): Thread {
  return { id, section: "September", title, preview: text, turns: [{ question, text }], thumbnail };
}

export const initialThreads: Thread[] = [
  { ...example("find", "Find My iPhone", "Show my demo phone on the map.", "Done."), section: "October" },
  { ...example("open", "“open history”", "Open history", "Here are your recent conversations."), preview: "" },
  { id: "park", section: "September", title: "Directions to Meadow Dr", preview: forecast, turns: park },
  example("books", "Book Reading Search", "Can you find a book reading tomorrow?",
    'I couldn\'t find any events explicitly named "book reading" on your calendar for tomorrow. The only event listed is “Read in the Park.”'),
  example("parks", "Bay Area Reading Club Events", "Suggest an outdoor reading spot.",
    "A great spot to read a novel on a sunny afternoon is Mothers Meadow, a quiet corner of Golden Gate Park."),
  example("code", "GitHub Pull Request", "What am I looking at?", "You are looking at a GitHub pull request titled “Organize preview views by module.” The change separates the reader and the toolbar.", "code"),
  example("history", "Browsing History", "Can you show me my recent pages?", "Here is your browsing history."),
  example("matcha", "Matcha Spots in San Francisco", "Where can I get matcha near the park?",
    "Some of the best matcha spots in San Francisco include Leaf & Stone in the Inner Sunset and the Meadow kiosk on Saturdays.", "meadow"),
  { id: "empty", section: "September", title: "New Conversation", preview: "", turns: [] },
  example("recent", "Browsing History", "Show my saved pages.", "Here’s your recent browsing history."),
  example("event", "Apple Event Timing", "When is the design showcase?", "The next Apple event is scheduled for September 9 in this sample calendar. It’s an all-day reminder."),
  example("supper", "Dinner in the Park", "What should we pack?", "A loaf of sourdough, a few ripe peaches and a pot of iced tea travel well."),
];

export const filters = ["All Conversations", "With Images", "With Events", "With Maps"] as const;
export type Filter = typeof filters[number];

export function filterHistory(threads: Thread[], filter: Filter, query: string) {
  const needle = query.trim().toLowerCase();
  return threads.filter(row => {
    if (filter === "With Images" && !row.thumbnail && !row.turns.some(t => t.attachment === "meadow")) return false;
    if (filter === "With Events" && !row.turns.some(t => t.event && !t.event.removed)) return false;
    if (filter === "With Maps" && !row.turns.some(t => t.maps)) return false;
    if (!needle) return true;
    const matches = (value?: string) => value?.toLowerCase().includes(needle);
    return matches(row.title) || matches(row.preview) || row.turns.some(t =>
      matches(t.question) || matches(t.text) || matches(t.event?.title) || matches(t.event?.location));
  });
}

export function mockReply(question: string, attachment?: Attachment): Answer {
  if (attachment === "meadow") return { text: "I see a sunny meadow surrounded by tall trees. It’s a lovely place to take a book and a picnic blanket." };
  if (attachment === "notes") return { text: "Your reading notes cover chapters one through three. The group plans to discuss the narrator’s change of heart during the walk home." };
  if (attachment === "place") return { text: "Mothers Meadow is in Golden Gate Park. Allow about 40 minutes for the trip in this example.", maps: true };
  if (/\b(calendar|schedule|meeting|event|add|tomorrow at)\b/i.test(question)) {
    const trip = /\b(transit|transportation|travel|commute)\b/i.test(question);
    return { text: "Here’s a sample calendar entry. Your real calendar hasn’t changed.", event: trip ? travel : reading };
  }
  if (/\b(map|maps|direction|directions|where|transit|drive|route|meadow)\b/i.test(question))
    return { text: "Here’s a sample route to Mothers Meadow. The trip takes about 40 minutes by transit.", maps: true };
  if (/\b(weather|forecast|temperature|rain|sunny)\b/i.test(question)) return { text: forecast };
  if (/\b(wear|bring|pack|dress)\b/i.test(question)) return { text: picnic };
  if (/\b(read|reading|book|books|park)\b/i.test(question))
    return { text: "The next Read in the Park meetup is Saturday at 2 PM. Bring a book you enjoy and something comfortable to sit on." };
  if (/\b(hello|hi|hey|siri)\b/i.test(question)) return { text: "Hi! What would you like to know about the day in the park?" };
  return { text: "This offline demo knows about the reading meetup. Try asking about tomorrow’s weather, directions, or a calendar event." };
}

export function sendMessage(thread: Thread): Thread {
  const question = thread.draft?.trim() ?? "";
  const attachment = thread.attachment;
  if (!question && !attachment) return thread;
  const answer = mockReply(question, attachment);
  const subject = question || (attachment ? attachments[attachment].name : "");
  return {
    ...thread, draft: "", attachment: undefined, section: "Today",
    title: thread.turns.length ? thread.title : Array.from(subject).slice(0, 70).join(""),
    preview: answer.text,
    thumbnail: attachment === "meadow" ? "meadow" : thread.thumbnail,
    turns: [...thread.turns, { question, attachment, ...answer }],
  };
}

export function toggleEvent(thread: Thread, index: number): Thread {
  return { ...thread, turns: thread.turns.map((turn, i) => i === index && turn.event
    ? { ...turn, event: { ...turn.event, removed: !turn.event.removed } }
    : turn) };
}
