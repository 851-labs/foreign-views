import type { IconName } from "../components/Icon";
import type { ReferenceGroup } from "./model";

export const groups = [
  { id: "api-components", path: "api/components", group: "Components", title: "Components", icon: "stack",
    description: "Compose native windows with JSX. Look up children, props, events and shared styles." },
  { id: "api-appkit", path: "api/appkit", group: "AppKit", title: "AppKit controls", icon: "window",
    description: "Construct and update AppKit controls directly in TypeScript, from buttons to paged tables." },
  { id: "api-packages", path: "api/packages", group: "Packages", title: "TypeScript packages", icon: "code",
    description: "Find the right import, inspect a method signature or follow a type to its consumers." },
  { id: "api-swift", path: "api/swift", group: "Swift", title: "Swift libraries", icon: "bridge",
    description: "Register a native module or host a TypeScript panel inside an existing SwiftUI app." },
  { id: "api-cli", path: "api/cli", group: "Commands", title: "Commands", icon: "terminal",
    description: "Run, inspect, test and package an app. Compare starter commands with SDK scripts." },
  { id: "api-config", path: "api/config", group: "Configuration", title: "Configuration", icon: "controls",
    description: "Connect native code to a project and define a module with its views, services and dependencies." },
] as const satisfies readonly {
  id: string; group: ReferenceGroup; path: string; title: string; icon: IconName; description: string;
}[];

export const directory = {
  id: "api", path: "api", title: "API reference", icon: "book",
  description: "Explore the native controls, TypeScript packages, Swift libraries and tools behind a Foreign Views app.",
} as const;

export const libraryPage = "api-components-sidebar-item";
export const stylePage = "api-components-style";

export function sectionKey(key: string) {
  return "section-" + key;
}

export function groupFor(group: string) {
  const entry = groups.find(g => g.group === group);
  if (!entry) throw Error("Unknown reference group " + group);
  return entry;
}
