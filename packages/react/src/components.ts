import type * as tags from "@foreign-views/core/tags";
import { nativeSlot, orderedSlots, type ComponentProps, type NativeDefinition, type NativeHandle, type NativeProps } from "@foreign-views/core";
import { createElement, type ComponentType, type Ref, type ReactNode } from "react";

type Views = ComponentProps<ReactNode>;

/** Bind a built-in host tag to its JSX props without a wrapper component. */
export function hostComponent<Name extends keyof Views>(_name: Name, kind: typeof tags[Name]) {
  return kind as unknown as ComponentType<Views[Name]>;
}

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
