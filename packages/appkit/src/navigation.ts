import * as kindsByName from "@foreign-views/core/tags";
import { View, type ComponentProps } from "@foreign-views/core";

type Views = { [K in keyof ComponentProps<never> as typeof kindsByName[K]]: ComponentProps<never>[K] };
function component<K extends keyof Views>(kind: K) {
  type Props = Omit<Views[K], "children">;
  return class extends View<Props> {
    constructor(children: readonly View[], ...args: {} extends Props ? [props?: Props] : [props: Props]) {
      super(kind, args[0] ?? ({} as Props), children);
    }
  };
}

export const SplitView = /* @__PURE__ */ component(kindsByName.SplitView);
export const SplitPane = /* @__PURE__ */ component(kindsByName.SplitPane);
export const Toolbar = /* @__PURE__ */ component(kindsByName.Toolbar);
export const ToolbarGroup = /* @__PURE__ */ component(kindsByName.ToolbarGroup);
export const Sidebar = /* @__PURE__ */ component(kindsByName.Sidebar);
export const SidebarSection = /* @__PURE__ */ component(kindsByName.SidebarSection);
export const SidebarItem = /* @__PURE__ */ component(kindsByName.SidebarItem);
export const SidebarFooter = /* @__PURE__ */ component(kindsByName.SidebarFooter);
