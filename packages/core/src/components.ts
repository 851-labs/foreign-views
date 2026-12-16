import type { Kind } from "./schema";
import type { Binding, BoundText, ControlBindings, StyleBindings } from "./bindings";

export interface Style {
  /** Application commands on the single root view of a window. */
  menuBar?: import("./menu").MenuBar;
  /** Direct bindings for disabled and opacity. Button and Action also accept selected. */
  bindProps?: StyleBindings;
  width?: number; height?: number; minWidth?: number; minHeight?: number;
  maxWidth?: number; maxHeight?: number; fill?: boolean; grow?: boolean;
  insetX?: number; top?: number; bottom?: number; leading?: number; trailing?: number;
  glass?: "capsule" | number; secondary?: boolean; color?: number; tint?: number;
  background?: number; backgroundOpacity?: number; radius?: number; border?: number;
  material?: "sidebar" | "popover" | "headerView" | "underWindowBackground";
  tail?: "leading" | "trailing";
  opacity?: number; fade?: number; transition?: boolean; disabled?: boolean;
  /** Omit from layout while retaining the node and its TypeScript state. */
  hidden?: boolean;
  help?: string; accessible?: string;
  /** Hide purely decorative content from assistive technology without changing its layout. */
  accessibilityHidden?: boolean;
  offsetX?: number; offsetY?: number; scaleEffect?: number; rotation?: number;
  animation?: "spring" | "easeInOut" | "easeIn" | "easeOut" | "linear" | "snappy";
  duration?: number; bounceAmount?: number;
}

type Stack<Child> = Style & {
  /** Keep related controls in a named group with individual actions. */
  accessibilityGroup?: boolean;
  children?: Child; spacing?: number;
  align?: "leading" | "center" | "trailing";
  alignY?: "top" | "center" | "bottom";
};
type Label = string | number | readonly (string | number)[];
type Weight = "thin" | "light" | "regular" | "medium" | "semibold" | "bold" | "heavy" | "black";
type ButtonStyle = Style & {
  icon?: string; symbolSize?: number; prominent?: boolean; large?: boolean; bounce?: number;
  variant?: "plain" | "glass" | "borderless";
};

export type Wave = number | { base: number; amplitude: number; frequency: number; phase?: number };
export interface MetalProps extends Style {
  /** MSL fragment function using FVVertex, FVFrame and optional device buffer 1. */
  shader: string;
  /** First 16 floats are also available in FVFrame.params. */
  uniforms?: readonly number[] | Float32Array;
  /** Optional read-only R8Unorm texture at fragment texture(0). */
  texture?: { width: number; height: number; pixels: Uint8Array };
  /** One float4 per point in the optional fvPointVertex / fvPointFragment pass. */
  particles?: Float32Array;
  paused?: boolean; speed?: number; fps?: number;
  /** Increment a token to reset the animation clock or open the PNG save sheet. */
  reset?: number; capture?: number;
  /** Let Metal update yaw and pitch in two adjacent uniform slots while dragging. */
  orbitOffset?: number; interactionReset?: number;
  onDrag?: (point: { x: number; y: number; dx: number; dy: number }) => void;
  onDragEnd?: (point: { x: number; y: number }) => void;
  onStats?: (fps: number, elapsedSeconds: number) => void;
  onCapture?: (filename: string) => void;
  onError?: (message: string) => void;
}
export interface WebProps extends Style {
  /** Trusted inline markup. Interactive pages explicitly opt in to scripts. */
  html: string; interactive?: boolean; payload?: string;
  onMessage?: (value: string) => void;
}
export interface WindowOptions {
  title: string; width: number; height: number; appearance?: "light" | "dark";
  minWidth?: number; minHeight?: number; background?: number;
  trafficLights?: "inset";
  host?: "swiftui" | "appkit";
  /** Validate compiled component contracts before presenting the window. */
  requires?: readonly import("./modules").NativeRequirement[];
}

/** Child is the renderer's own JSX element type. The wire has no JSX dependency. */
export interface ComponentProps<Child> {
  /** The window root. Add a Toolbar, an optional Sidebar, and one or more SplitPanes. */
  SplitView: Style & { children?: Child };
  /** One child. Width is the starting size, minWidth and maxWidth constrain resizing. */
  SplitPane: Style & { children?: Child };
  /** Native window commands. A Divider tracks a split boundary, a TextField becomes search. */
  Toolbar: Style & { children?: Child; title?: string; subtitle?: string };
  /** Keep related buttons and menus together in the window toolbar. */
  ToolbarGroup: Style & { children?: Child };
  /** Native source list. Omit collapsed to let AppKit manage visibility. */
  Sidebar: Style & {
    children?: Child; collapsed?: boolean; onCollapsedChange?: (collapsed: boolean) => void;
  };
  /** Sections open by default. Use expanded for controlled disclosure. */
  SidebarSection: Style & {
    children?: Child; label: string; badge?: string; defaultExpanded?: boolean;
    expanded?: boolean; onExpandedChange?: (expanded: boolean) => void;
  };
  /** Nest items for disclosure and a Menu for actions on the right-clicked row. */
  SidebarItem: Style & {
    children?: Child; label: string; title?: string; icon?: string; badge?: string; selected?: boolean;
    onPress: () => void; defaultExpanded?: boolean; expanded?: boolean; onExpandedChange?: (expanded: boolean) => void;
  };
  /** One child pinned below the scrolling rows. Set height in points. */
  SidebarFooter: Style & { children?: Child };
  VStack: Stack<Child>;
  HStack: Stack<Child>;
  ZStack: Stack<Child>;
  FixedRows: Stack<Child> & {
    itemCount: number; rowHeight: number; first?: number; indicator?: boolean;
    onRange: (range: {first: number; count: number}) => void;
  };
  ScrollView: Stack<Child> & { lazy?: boolean; indicator?: boolean; scrollToEnd?: number };
  Action: Stack<Child> & {
    label: string; selected?: boolean; onPress: () => void; shortcut?: string;
    bindProps?: ControlBindings;
  };
  Spacer: Style;
  Divider: Style & { vertical?: boolean };
  Text: Style & {
    weight?: Weight; size?: number; rounded?: boolean; mono?: boolean;
    italic?: boolean; digits?: boolean; singleLine?: boolean; numeric?: boolean;
    tracking?: number; lineLimit?: number; scale?: number; selectable?: boolean;
    textAlign?: "leading" | "center" | "trailing"; lineSpacing?: number; lineHeight?: number;
  } & ({ children: Label; bind?: never } | { children?: never; bind: Binding<BoundText> });
  Symbol: Style & { icon: string; symbolSize?: number; weight?: Weight };
  Image: Style & { source: string; fit?: "fit" | "fill" };
  Button: ButtonStyle & {
    children?: Label; label?: string; onPress: () => void; selected?: boolean; shortcut?: string;
    bindProps?: ControlBindings;
  };
  Menu: Omit<ButtonStyle, "variant"> & { label: string; children?: Child; variant?: ButtonStyle["variant"] | "context" };
  TextField: Style & {
    label: string; value: string; onChange: (value: string) => void; onSubmit?: () => void;
    variant?: "plain" | "rounded"; focusToken?: number; size?: number; multiline?: boolean;
  };
  Toggle: Style & { label: string; value: boolean; onChange: (on: boolean) => void };
  Slider: Style & {
    value: number; label: string; onChange: (value: number) => void; min?: number; max?: number;
  };
  MeshGradient: Style & { columns: number; points: [Wave, Wave][]; colors: number[] };
  LinearGradient: Style & { colors: readonly number[]; vertical?: boolean };
  MetalView: MetalProps;
  WebView: WebProps;
}

export const kindsByName = {
  SplitView: "splitView", SplitPane: "splitPane", Toolbar: "toolbar", ToolbarGroup: "toolbarGroup",
  Sidebar: "sidebar", SidebarSection: "sidebarSection", SidebarItem: "sidebarItem", SidebarFooter: "sidebarFooter",
  VStack: "vstack", HStack: "hstack", ZStack: "zstack", FixedRows: "list",
  ScrollView: "scroll", Action: "action", Spacer: "spacer", Divider: "divider",
  Text: "text", Symbol: "symbol", Image: "image", Button: "button", Menu: "menu",
  TextField: "field", Toggle: "toggle", Slider: "slider", MeshGradient: "mesh",
  LinearGradient: "gradient", MetalView: "metal", WebView: "web",
} as const satisfies Record<keyof ComponentProps<unknown>, Exclude<Kind, "root">>;
