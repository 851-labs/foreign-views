import { View, kindsByName, type ComponentProps } from "@foreign-views/core";

type Views = ComponentProps<never>;
function component<K extends keyof Views>(name: K) {
  type Props = Omit<Views[K], "children">;
  return class extends View<Props> {
    constructor(children: readonly View[], ...args: {} extends Props ? [props?: Props] : [props: Props]) {
      super(kindsByName[name], args[0] ?? ({} as Props), children);
    }
  };
}

export const SplitView = /* @__PURE__ */ component("SplitView");
export const SplitPane = /* @__PURE__ */ component("SplitPane");
export const Toolbar = /* @__PURE__ */ component("Toolbar");
export const ToolbarGroup = /* @__PURE__ */ component("ToolbarGroup");
export const Sidebar = /* @__PURE__ */ component("Sidebar");
export const SidebarSection = /* @__PURE__ */ component("SidebarSection");
export const SidebarItem = /* @__PURE__ */ component("SidebarItem");
export const SidebarFooter = /* @__PURE__ */ component("SidebarFooter");
