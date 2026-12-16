import { kindsByName, View, type ComponentProps, type Style } from "@foreign-views/core";

export type { Style, Wave, WebProps } from "@foreign-views/core";
export type SwiftUIProps = ComponentProps<never>;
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
  constructor(content: View, style: Style) { super("zstack", style, [content]); }
}

export function modify(content: View, ...layers: Style[]) {
  return layers.reduce<View>((child, layer) => new Modified(child, layer), content);
}

function stack<K extends Container>(name: K) {
  type Props = Omit<SwiftUIProps[K], "children">;
  return class extends SwiftView<Props> {
    constructor(children: readonly View[], ...args: {} extends Props ? [props?: Props] : [props: Props]) {
      super(kindsByName[name], args[0] ?? ({} as Props), children);
    }
  };
}

function leaf<K extends Leaf>(name: K) {
  type Props = SwiftUIProps[K];
  return class extends SwiftView<Props> {
    constructor(...args: {} extends Props ? [props?: Props] : [props: Props]) {
      super(kindsByName[name], args[0] ?? ({} as Props));
    }
  };
}

export class Text extends SwiftView<SwiftUIProps["Text"]> {
  constructor(value: string | number, style: Omit<SwiftUIProps["Text"], "children" | "bind"> = {}) {
    super("text", { ...style, children: value });
  }
  setText(value: string | number) { return this.set({ children: value }); }
}

export const VStack = stack("VStack");
export const HStack = stack("HStack");
export const ZStack = stack("ZStack");
export const ScrollView = stack("ScrollView");
export const FixedRows = stack("FixedRows");
export const Action = stack("Action");
export const Menu = stack("Menu");
export const Spacer = leaf("Spacer");
export const Divider = leaf("Divider");
export const Symbol = leaf("Symbol");
export const Image = leaf("Image");
export const Button = leaf("Button");
export const TextField = leaf("TextField");
export const Toggle = leaf("Toggle");
export const Slider = leaf("Slider");
export const MeshGradient = leaf("MeshGradient");
export const LinearGradient = leaf("LinearGradient");
export const WebView = leaf("WebView");
export type { AppCommand, AppMenu, MenuBar, NativeEdit } from "@foreign-views/core";
