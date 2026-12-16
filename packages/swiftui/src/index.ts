import * as kindsByName from "@foreign-views/core/tags";
import { View, type ComponentProps, type Style } from "@foreign-views/core";

export type { Style, Wave, WebProps } from "@foreign-views/core";
export type SwiftUIProps = ComponentProps<never>;
type ByKind = { [K in keyof SwiftUIProps as typeof kindsByName[K]]: SwiftUIProps[K] };
type Container = "VStack" | "HStack" | "ZStack" | "ScrollView" | "FixedRows" | "Action" | "Menu";
type Leaf = Exclude<keyof SwiftUIProps, Container | "Text" | "MetalView">;

/** Each extra layer outside the original view has its own scope. In particular,
 * padding and a background can be applied in either order, more than once. */
export class SwiftView<P extends object> extends View<P> {
  modifier(style: Style) { return new Modified(this, style); }
  padding(points: number) { return this.modifier({ top: points, bottom: points, insetX: points }); }
  background(rgb: number, radius?: number) { return this.modifier({ background: rgb, radius }); }
  opacity(value: number) { return this.modifier({ opacity: value }); }
  glass(shape: number | "capsule" = "capsule") { return this.modifier({ glass: shape }); }
}

export class Modified extends SwiftView<Style> {
  constructor(content: View, style: Style) { super(kindsByName.ZStack, style, [content]); }
}

export function modify(content: View, ...layers: Style[]) {
  return layers.reduce<View>((child, layer) => new Modified(child, layer), content);
}

function stack<K extends typeof kindsByName[Container]>(kind: K) {
  type Props = Omit<ByKind[K], "children">;
  return class extends SwiftView<Props> {
    constructor(children: readonly View[], ...args: {} extends Props ? [props?: Props] : [props: Props]) {
      super(kind, args[0] ?? ({} as Props), children);
    }
  };
}

function leaf<K extends typeof kindsByName[Leaf]>(kind: K) {
  type Props = ByKind[K];
  return class extends SwiftView<Props> {
    constructor(...args: {} extends Props ? [props?: Props] : [props: Props]) {
      super(kind, args[0] ?? ({} as Props));
    }
  };
}

export class Text extends SwiftView<SwiftUIProps["Text"]> {
  constructor(value: string | number, style: Omit<SwiftUIProps["Text"], "children" | "bind"> = {}) {
    super(kindsByName.Text, { ...style, children: value });
  }
  setText(value: string | number) { return this.set({ children: value }); }
}

export const VStack = /* @__PURE__ */ stack(kindsByName.VStack);
export const HStack = /* @__PURE__ */ stack(kindsByName.HStack);
export const ZStack = /* @__PURE__ */ stack(kindsByName.ZStack);
export const ScrollView = /* @__PURE__ */ stack(kindsByName.ScrollView);
export const FixedRows = /* @__PURE__ */ stack(kindsByName.FixedRows);
export const Action = /* @__PURE__ */ stack(kindsByName.Action);
export const Menu = /* @__PURE__ */ stack(kindsByName.Menu);
export const Spacer = /* @__PURE__ */ leaf(kindsByName.Spacer);
export const Divider = /* @__PURE__ */ leaf(kindsByName.Divider);
export const Symbol = /* @__PURE__ */ leaf(kindsByName.Symbol);
export const Image = /* @__PURE__ */ leaf(kindsByName.Image);
export const Button = /* @__PURE__ */ leaf(kindsByName.Button);
export const TextField = /* @__PURE__ */ leaf(kindsByName.TextField);
export const Toggle = /* @__PURE__ */ leaf(kindsByName.Toggle);
export const Slider = /* @__PURE__ */ leaf(kindsByName.Slider);
export const MeshGradient = /* @__PURE__ */ leaf(kindsByName.MeshGradient);
export const LinearGradient = /* @__PURE__ */ leaf(kindsByName.LinearGradient);
export const WebView = /* @__PURE__ */ leaf(kindsByName.WebView);
export type { AppCommand, AppMenu, MenuBar, NativeEdit } from "@foreign-views/core";
