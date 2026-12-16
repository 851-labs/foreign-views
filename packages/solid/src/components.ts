import * as kindsByName from "@foreign-views/core/tags";
import {
  Instance, nativeSlot, orderedSlots, type ComponentProps, type Props, type NativeDefinition, type NativeHandle, type NativeProps, type Kind,
} from "@foreign-views/core";
import type { Ref } from "solid-js";
import type { JSX } from "./jsx-runtime";
import { $PROXY, children, createMemo, createRenderEffect, useContext } from "./client";
import { bindChildren, Native } from "./renderer";

type Views = ComponentProps<JSX.Element>;

function component<Name extends keyof Views>(name: Name, kind: typeof kindsByName[Name]) {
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

export const SplitView = /* @__PURE__ */ component("SplitView", kindsByName.SplitView);
export const SplitPane = /* @__PURE__ */ component("SplitPane", kindsByName.SplitPane);
export const Toolbar = /* @__PURE__ */ component("Toolbar", kindsByName.Toolbar);
export const ToolbarGroup = /* @__PURE__ */ component("ToolbarGroup", kindsByName.ToolbarGroup);
export const Sidebar = /* @__PURE__ */ component("Sidebar", kindsByName.Sidebar);
export const SidebarSection = /* @__PURE__ */ component("SidebarSection", kindsByName.SidebarSection);
export const SidebarItem = /* @__PURE__ */ component("SidebarItem", kindsByName.SidebarItem);
export const SidebarFooter = /* @__PURE__ */ component("SidebarFooter", kindsByName.SidebarFooter);
export const VStack = /* @__PURE__ */ component("VStack", kindsByName.VStack);
export const HStack = /* @__PURE__ */ component("HStack", kindsByName.HStack);
export const ZStack = /* @__PURE__ */ component("ZStack", kindsByName.ZStack);
export const FixedRows = /* @__PURE__ */ component("FixedRows", kindsByName.FixedRows);
export const ScrollView = /* @__PURE__ */ component("ScrollView", kindsByName.ScrollView);
export const Action = /* @__PURE__ */ component("Action", kindsByName.Action);
export const Spacer = /* @__PURE__ */ component("Spacer", kindsByName.Spacer);
export const Divider = /* @__PURE__ */ component("Divider", kindsByName.Divider);
export const Text = /* @__PURE__ */ component("Text", kindsByName.Text);
export const Symbol = /* @__PURE__ */ component("Symbol", kindsByName.Symbol);
export const Image = /* @__PURE__ */ component("Image", kindsByName.Image);
export const Button = /* @__PURE__ */ component("Button", kindsByName.Button);
export const Menu = /* @__PURE__ */ component("Menu", kindsByName.Menu);
export const TextField = /* @__PURE__ */ component("TextField", kindsByName.TextField);
export const Toggle = /* @__PURE__ */ component("Toggle", kindsByName.Toggle);
export const Slider = /* @__PURE__ */ component("Slider", kindsByName.Slider);
export const MeshGradient = /* @__PURE__ */ component("MeshGradient", kindsByName.MeshGradient);
export const LinearGradient = /* @__PURE__ */ component("LinearGradient", kindsByName.LinearGradient);
export const MetalView = /* @__PURE__ */ component("MetalView", kindsByName.MetalView);
export const WebView = /* @__PURE__ */ component("WebView", kindsByName.WebView);
