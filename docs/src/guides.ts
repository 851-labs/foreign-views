import type { ReactElement } from "react";
import type { IconName } from "./components/Icon";

export interface Guide {
  id: string;
  group: string;
  title: string;
  icon: IconName;
  load: () => Promise<{ default: () => ReactElement }>;
}

// Sidebar order, prerender targets and lazy chunks share this list.
export const guides: Guide[] = [
  { id: "overview", group: "Get started", title: "Overview", icon: "book", load: () => import("./guides/overview") },
  { id: "quickstart", group: "Get started", title: "Quickstart", icon: "terminal", load: () => import("./guides/quickstart") },
  { id: "appkit", group: "Get started", title: "AppKit in TypeScript", icon: "window", load: () => import("./guides/appkit") },
  { id: "frameworks", group: "Get started", title: "React & Solid", icon: "frameworks", load: () => import("./guides/frameworks") },
  { id: "refresh", group: "Get started", title: "Fast Refresh", icon: "refresh", load: () => import("./guides/refresh") },
  { id: "apps", group: "Get started", title: "Apps", icon: "apps", load: () => import("./guides/apps") },
  { id: "windows", group: "API reference", title: "Windows", icon: "window", load: () => import("./guides/windows") },
  { id: "hybrid", group: "API reference", title: "Mix native views", icon: "stack", load: () => import("./guides/hybrid") },
  { id: "embedded", group: "API reference", title: "Embed in SwiftUI", icon: "window", load: () => import("./guides/embedded") },
  { id: "native-modules", group: "API reference", title: "Native modules", icon: "code", load: () => import("./guides/native-modules") },
  { id: "layout", group: "API reference", title: "Layout & styling", icon: "stack", load: () => import("./guides/layout") },
  { id: "controls", group: "API reference", title: "Native controls", icon: "controls", load: () => import("./guides/controls") },
  { id: "lists", group: "API reference", title: "Lists & scrolling", icon: "list", load: () => import("./guides/lists") },
  { id: "webview", group: "API reference", title: "WebView", icon: "web", load: () => import("./guides/webview") },
  { id: "metalview", group: "API reference", title: "MetalView", icon: "metal", load: () => import("./guides/metalview") },
  { id: "inspector", group: "Internals", title: "Inspector", icon: "inspect", load: () => import("./guides/inspector") },
  { id: "architecture", group: "Internals", title: "Architecture", icon: "bridge", load: () => import("./guides/architecture") },
  { id: "performance", group: "Internals", title: "Performance", icon: "performance", load: () => import("./guides/performance") },
];
