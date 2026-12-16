import * as kindsByName from "@foreign-views/core/tags";
import { nativeSlot, orderedSlots, type ComponentProps, type NativeDefinition, type NativeHandle, type NativeProps } from "@foreign-views/core";
import { createElement, type ComponentType, type Ref, type ReactNode } from "react";
export type { NativeHandle, Style, Wave, MetalProps, WebProps, WindowOptions } from "@foreign-views/core";

// Host tags are string values at runtime. This avoids one wrapper fiber per
// native element while keeping JSX children and callbacks fully typed.
type Views = ComponentProps<ReactNode>;
type ByKind = { [K in keyof Views as typeof kindsByName[K]]: Views[K] };
function component<K extends keyof ByKind>(kind: K) {
  return kind as unknown as ComponentType<ByKind[K]>;
}

export const SplitView = /* @__PURE__ */ component(kindsByName.SplitView);
export const SplitPane = /* @__PURE__ */ component(kindsByName.SplitPane);
export const Toolbar = /* @__PURE__ */ component(kindsByName.Toolbar);
export const ToolbarGroup = /* @__PURE__ */ component(kindsByName.ToolbarGroup);
export const Sidebar = /* @__PURE__ */ component(kindsByName.Sidebar);
export const SidebarSection = /* @__PURE__ */ component(kindsByName.SidebarSection);
export const SidebarItem = /* @__PURE__ */ component(kindsByName.SidebarItem);
export const SidebarFooter = /* @__PURE__ */ component(kindsByName.SidebarFooter);
export const VStack = /* @__PURE__ */ component(kindsByName.VStack);
export const HStack = /* @__PURE__ */ component(kindsByName.HStack);
export const ZStack = /* @__PURE__ */ component(kindsByName.ZStack);
export const FixedRows = /* @__PURE__ */ component(kindsByName.FixedRows);
export const ScrollView = /* @__PURE__ */ component(kindsByName.ScrollView);
export const Action = /* @__PURE__ */ component(kindsByName.Action);
export const Spacer = /* @__PURE__ */ component(kindsByName.Spacer);
export const Divider = /* @__PURE__ */ component(kindsByName.Divider);
export const Text = /* @__PURE__ */ component(kindsByName.Text);
export const Symbol = /* @__PURE__ */ component(kindsByName.Symbol);
export const Image = /* @__PURE__ */ component(kindsByName.Image);
export const Button = /* @__PURE__ */ component(kindsByName.Button);
export const Menu = /* @__PURE__ */ component(kindsByName.Menu);
export const TextField = /* @__PURE__ */ component(kindsByName.TextField);
export const Toggle = /* @__PURE__ */ component(kindsByName.Toggle);
export const Slider = /* @__PURE__ */ component(kindsByName.Slider);
export const MeshGradient = /* @__PURE__ */ component(kindsByName.MeshGradient);
export const LinearGradient = /* @__PURE__ */ component(kindsByName.LinearGradient);
export const MetalView = /* @__PURE__ */ component(kindsByName.MetalView);
export const WebView = /* @__PURE__ */ component(kindsByName.WebView);

/** Adapt an installed native view without adding a new host tag for each module. */
export function nativeComponent<D extends NativeDefinition>(definition: D) {
  return function Native(props: NativeProps<D, ReactNode> & { ref?: Ref<NativeHandle<D>> }) {
    if (!definition.slots) return createElement("native", { ...props, definition });
    const { slots, children, ...input } = props as Record<string, unknown>;
    const groups = orderedSlots<ReactNode>(definition, slots, children).map(([name, child]) =>
      createElement("native", { key: name, definition: nativeSlot, name }, child));
    return createElement("native", { ...input, definition }, ...groups);
  };
}
