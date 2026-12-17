import type { ReactElement } from "react";
import type { IconName } from "./components/Icon";

export type ArticleLoader = () => Promise<{ default: () => ReactElement }>;
export interface Guide {
  id: string;
  group: string;
  title: string;
  icon: IconName;
  load: ArticleLoader;
}

// Reading order is independent of the reference catalog.
export const guides: Guide[] = [
  { id: "quickstart", group: "Getting started", title: "Quick start", icon: "terminal", load: () => import("./guides/quickstart") },
  { id: "first-app", group: "Getting started", title: "Your first app", icon: "terminal", load: () => import("./guides/first-app") },
  { id: "architecture", group: "Getting started", title: "Architecture", icon: "bridge", load: () => import("./guides/architecture") },
  { id: "apps", group: "Getting started", title: "Example apps", icon: "apps", load: () => import("./guides/apps") },
  { id: "layout", group: "Guides", title: "Layout & styling", icon: "stack", load: () => import("./guides/layout") },
  { id: "controls", group: "Guides", title: "Native controls", icon: "controls", load: () => import("./guides/controls") },
  { id: "windows", group: "Guides", title: "Windows", icon: "window", load: () => import("./guides/windows") },
  { id: "lists", group: "Guides", title: "Lists & scrolling", icon: "list", load: () => import("./guides/lists") },
  { id: "hybrid", group: "Guides", title: "Mix native views", icon: "stack", load: () => import("./guides/hybrid") },
  { id: "testing", group: "Guides", title: "State & testing", icon: "controls", load: () => import("./guides/testing") },
  { id: "refresh", group: "Guides", title: "Fast Refresh", icon: "refresh", load: () => import("./guides/refresh") },
  { id: "counter-guide", group: "Examples", title: "Build a counter", icon: "book", load: () => import("./guides/counter") },
  { id: "mail-guide", group: "Examples", title: "Build a Mail sidebar", icon: "list", load: () => import("./guides/mail") },
  { id: "appkit", group: "Examples", title: "AppKit in TypeScript", icon: "window", load: () => import("./guides/appkit") },
  { id: "frameworks", group: "Examples", title: "React & Solid", icon: "frameworks", load: () => import("./guides/frameworks") },
  { id: "webview", group: "Native integration", title: "WebView", icon: "web", load: () => import("./guides/webview") },
  { id: "metalview", group: "Native integration", title: "MetalView", icon: "metal", load: () => import("./guides/metalview") },
  { id: "extensions", group: "Native integration", title: "Extend the SDK", icon: "code", load: () => import("./guides/extensions") },
  { id: "native-modules", group: "Native integration", title: "Native modules", icon: "code", load: () => import("./guides/native-modules") },
  { id: "embedded", group: "Native integration", title: "Embed in SwiftUI", icon: "window", load: () => import("./guides/embedded") },
  { id: "inspector", group: "Development", title: "Inspector", icon: "inspect", load: () => import("./guides/inspector") },
  { id: "shipping", group: "Development", title: "Build a signed app", icon: "terminal", load: () => import("./guides/shipping") },
  { id: "troubleshooting", group: "Development", title: "Troubleshooting", icon: "search", load: () => import("./guides/troubleshooting") },
  { id: "performance", group: "Development", title: "Performance", icon: "performance", load: () => import("./guides/performance") },
];
