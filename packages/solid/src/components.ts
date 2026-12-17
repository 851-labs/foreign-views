import type * as tags from "@foreign-views/core/tags";
import {
  Instance, nativeSlot, orderedSlots, type ComponentProps, type Props, type NativeDefinition, type NativeHandle, type NativeProps, type Kind,
} from "@foreign-views/core";
import type { Ref } from "solid-js";
import type { JSX } from "./jsx-runtime";
import { $PROXY, children, createMemo, createRenderEffect, useContext } from "./client";
import { bindChildren, Native } from "./renderer";

type Views = ComponentProps<JSX.Element>;

/** Bind a built-in host tag to its JSX props and reactive owner. */
export function hostComponent<Name extends keyof Views>(name: Name, kind: typeof tags[Name]) {
  return makeComponent<Views[Name]>(name, kind);
}

export function nativeComponent<D extends NativeDefinition>(definition: D) {
  type Handle = D extends { commands: object } ? NativeHandle<D> : Instance;
  return makeComponent<NativeProps<D, JSX.Element>>(definition.name, "native", definition) as
    (props: NativeProps<D, JSX.Element> & { ref?: Ref<Handle> }) => JSX.Element;
}

function makeComponent<T>(name: string, kind: Kind, definition?: NativeDefinition) {
  return function NativeView(props: T & { ref?: Ref<Instance> }): JSX.Element {
    const host = useContext(Native);
    if (!host) throw Error(name + " must be created inside a Foreign Views Solid root");
    const source = props as Props;
    const readChildren = () => source.children as JSX.Element;
    const label = kind === "text" || kind === "button" ? children(readChildren) : undefined;
    let node!: Instance;
    createRenderEffect(() => {
      // Read all getters together. This lets dependent values like slider
      // bounds and value validate as one update. Keep event closures in JS.
      const input: Props = {};
      for (const key of Object.keys(source)) {
        if (key !== "children" && key !== "ref" && !(definition?.slots && key === "slots")) input[key] = source[key];
      }
      if (label) input.children = label();
      if (definition) input.definition = definition;
      if (node) {
        node.update(input);
        host.invalidate();
      } else {
        node = new Instance(host.tree, kind, input);
      }
    });
    if (!node) return null; // Solid routed an initial prop error to a boundary.
    // A dynamic JSX spread can acquire a children prop after mount.
    if (definition?.slots) {
      const values = createMemo(() => orderedSlots<JSX.Element>(definition, source.slots, source.children));
      definition.slots.forEach((name, index) => {
        const group = new Instance(host.tree, "native", { definition: nativeSlot, name });
        node.add(group, undefined, true);
        bindChildren(host, group, () => values()[index][1]);
      });
    } else if (!label && ("children" in source || $PROXY in source)) bindChildren(host, node, readChildren);
    if (typeof props.ref === "function") props.ref(node);
    // Solid's JSX.Element type includes DOM nodes. At this boundary the
    // concrete host value is a native instance instead.
    return node as unknown as JSX.Element;
  };
}
