import { kindsByName, nativeSlot, orderedSlots, type ComponentProps, type NativeDefinition, type NativeHandle, type NativeProps } from "@foreign-views/core";
import { createElement, type ComponentType, type Ref, type ReactNode } from "react";
export type { NativeHandle, Style, Wave, MetalProps, WebProps, WindowOptions } from "@foreign-views/core";

// Host tags are string values at runtime. This avoids one wrapper fiber per
// native element while keeping JSX children and callbacks fully typed.
type Native = ComponentProps<ReactNode>;
export const {
  VStack, HStack, ZStack, FixedRows, ScrollView, Action, Spacer, Divider,
  Text, Symbol, Image, Button, Menu, TextField, Toggle, Slider, MeshGradient,
  LinearGradient, MetalView, WebView,
} = kindsByName as unknown as { [K in keyof Native]: ComponentType<Native[K]> };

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
