import type { ReactElement } from "react";

export type ArticleLoader = () => Promise<{ default: () => ReactElement }>;
export interface Guide {
  id: string;
  group: string;
  title: string;
  load: ArticleLoader;
}

// The sidebar and previous/next links follow this reading order.
const groups: Record<string, Omit<Guide, "group">[]> = {
  "Get started": [
    { id: "quickstart", title: "Your first app", load: () => import("./guides/quickstart") },
    { id: "architecture", title: "How it works", load: () => import("./guides/architecture") },
  ],
  Frameworks: [
    { id: "appkit", title: "TypeScript with AppKit", load: () => import("./guides/appkit") },
    { id: "react", title: "React", load: () => import("./guides/react") },
    { id: "solid", title: "Solid", load: () => import("./guides/solid") },
  ],
  "Build interfaces": [
    { id: "layout", title: "Layout & styling", load: () => import("./guides/layout") },
    { id: "controls", title: "Buttons & fields", load: () => import("./guides/controls") },
    { id: "windows", title: "Windows & toolbars", load: () => import("./guides/windows") },
    { id: "lists", title: "Lists & scrolling", load: () => import("./guides/lists") },
    { id: "mail-guide", title: "Sidebars & menus", load: () => import("./guides/mail") },
    { id: "webview", title: "Web content", load: () => import("./guides/webview") },
    { id: "metalview", title: "Metal graphics", load: () => import("./guides/metalview") },
  ],
  "Native integration": [
    { id: "hybrid", title: "Mix native views", load: () => import("./guides/hybrid") },
    { id: "native-modules", title: "Native modules", load: () => import("./guides/native-modules") },
    { id: "embedded", title: "Embed in SwiftUI", load: () => import("./guides/embedded") },
    { id: "extensions", title: "Custom controls", load: () => import("./guides/extensions") },
  ],
  "Test & debug": [
    { id: "refresh", title: "Fast Refresh", load: () => import("./guides/refresh") },
    { id: "testing", title: "State & testing", load: () => import("./guides/testing") },
    { id: "inspector", title: "Inspect a running app", load: () => import("./guides/inspector") },
    { id: "troubleshooting", title: "Troubleshooting", load: () => import("./guides/troubleshooting") },
    { id: "performance", title: "Performance", load: () => import("./guides/performance") },
  ],
  Ship: [
    { id: "shipping", title: "Build a signed app", load: () => import("./guides/shipping") },
  ],
};

export const guideGroups = new Map<string, Guide[]>();
for (const [group, entries] of Object.entries(groups)) {
  guideGroups.set(group, entries.map(entry => ({ ...entry, group })));
}
export const lessons = [...guideGroups.values()].flat();

// The examples directory is authored like a guide but has its own navigation.
export const guides: Guide[] = [
  ...lessons,
  { id: "apps", group: "Examples", title: "Examples", load: () => import("./guides/apps") },
];

export function sectionFor(pageId: string) {
  if (pageId === "apps") return "Examples";
  if (pageId === "api" || pageId.startsWith("api-")) return "Reference";
  return "Guides";
}
