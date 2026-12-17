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
  { id: "overview", group: "Start", title: "Overview", icon: "book", load: () => import("./guides/overview") },
  { id: "quickstart", group: "Start", title: "Quickstart", icon: "terminal", load: () => import("./guides/quickstart") },
  { id: "appkit", group: "Start", title: "AppKit in TypeScript", icon: "window", load: () => import("./guides/appkit") },
  { id: "frameworks", group: "Start", title: "React & Solid", icon: "frameworks", load: () => import("./guides/frameworks") },
  { id: "refresh", group: "Start", title: "Fast Refresh", icon: "refresh", load: () => import("./guides/refresh") },
  { id: "apps", group: "Examples", title: "Example apps", icon: "apps", load: () => import("./guides/apps") },
  { id: "mail-guide", group: "Examples", title: "Build a Mail sidebar", icon: "list", load: () => import("./guides/mail") },
  { id: "windows", group: "Guides", title: "Windows", icon: "window", load: () => import("./guides/windows") },
  { id: "layout", group: "Guides", title: "Layout & styling", icon: "stack", load: () => import("./guides/layout") },
  { id: "controls", group: "Guides", title: "Native controls", icon: "controls", load: () => import("./guides/controls") },
  { id: "lists", group: "Guides", title: "Lists & scrolling", icon: "list", load: () => import("./guides/lists") },
  { id: "testing", group: "Guides", title: "State & testing", icon: "controls", load: () => import("./guides/testing") },
  { id: "inspector", group: "Guides", title: "Inspector", icon: "inspect", load: () => import("./guides/inspector") },
  { id: "hybrid", group: "Guides", title: "Mix native views", icon: "stack", load: () => import("./guides/hybrid") },
  { id: "webview", group: "Guides", title: "WebView", icon: "web", load: () => import("./guides/webview") },
  { id: "metalview", group: "Guides", title: "MetalView", icon: "metal", load: () => import("./guides/metalview") },
  { id: "extensions", group: "Guides", title: "Extend the SDK", icon: "code", load: () => import("./guides/extensions") },
  { id: "native-modules", group: "Guides", title: "Native modules", icon: "code", load: () => import("./guides/native-modules") },
  { id: "embedded", group: "Guides", title: "Embed in SwiftUI", icon: "window", load: () => import("./guides/embedded") },
  { id: "shipping", group: "Guides", title: "Build a signed app", icon: "terminal", load: () => import("./guides/shipping") },
  { id: "troubleshooting", group: "Guides", title: "Troubleshooting", icon: "search", load: () => import("./guides/troubleshooting") },
  { id: "architecture", group: "Internals", title: "Architecture", icon: "bridge", load: () => import("./guides/architecture") },
  { id: "performance", group: "Internals", title: "Performance", icon: "performance", load: () => import("./guides/performance") },
];
