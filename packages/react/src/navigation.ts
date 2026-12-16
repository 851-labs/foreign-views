import { kindsByName, type ComponentProps } from "@foreign-views/core";
import type { ComponentType, ReactNode } from "react";

type Views = ComponentProps<ReactNode>;
function component<K extends keyof Views>(name: K) {
  return kindsByName[name] as unknown as ComponentType<Views[K]>;
}

export const SplitView = /* @__PURE__ */ component("SplitView");
export const SplitPane = /* @__PURE__ */ component("SplitPane");
export const Toolbar = /* @__PURE__ */ component("Toolbar");
export const ToolbarGroup = /* @__PURE__ */ component("ToolbarGroup");
export const Sidebar = /* @__PURE__ */ component("Sidebar");
export const SidebarSection = /* @__PURE__ */ component("SidebarSection");
export const SidebarItem = /* @__PURE__ */ component("SidebarItem");
export const SidebarFooter = /* @__PURE__ */ component("SidebarFooter");
