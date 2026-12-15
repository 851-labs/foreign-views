// Constructors describe SwiftUI views. Only data crosses the FFI boundary.
export type Style = {
  width?: number; height?: number; fill?: boolean;
  insetX?: number; top?: number; bottom?: number;
  glass?: "capsule" | number; secondary?: boolean;
  size?: number; weight?: "medium" | "bold"; rounded?: boolean;
  digits?: boolean; singleLine?: boolean; numeric?: boolean;
  opacity?: number; fade?: number; transition?: boolean;
};
type Stack = Style & { spacing?: number; align?: "leading" | "center" };
type Event = "press" | "change" | "submit";
type Handler = (value: unknown) => void;
type Kind = "vstack" | "hstack" | "zstack" | "spacer" | "text" | "symbol" |
  "field" | "button" | "toggle" | "slider" | "mesh" | "web";
export type View = {
  kind: Kind;
  props: Record<string, unknown>;
  children: View[];
  events?: Partial<Record<Event, Handler>>;
};
type Child = View | false | null;
function node(kind: Kind, props: View["props"], children: Child[] = [], events?: View["events"]): View {
  return { kind, props, children: children.filter((child): child is View => !!child), events };
}
export const VStack = (children: Child[], options: Stack = {}) => node("vstack", options, children);
export const HStack = (children: Child[], options: Stack = {}) => node("hstack", options, children);
export const ZStack = (children: Child[], options: Style = {}) => node("zstack", options, children);
export const Spacer = () => node("spacer", {});
export const Text = (text: string, options: Style = {}) => node("text", { ...options, text });
export const Symbol = (icon: string, options: Style = {}) => node("symbol", { ...options, icon });

export function Button(label: string, onPress: () => void, options: Style & {
  icon?: string; prominent?: boolean; large?: boolean; bounce?: number;
} = {}) {
  return node("button", { ...options, label }, [], { press: onPress });
}

export function TextField(label: string, value: string, onChange: (text: string) => void,
                          onSubmit?: () => void, options: Style = {}) {
  return node("field", { ...options, label, text: value }, [], {
    change: value => onChange(String(value)), submit: onSubmit
  });
}
export function Toggle(label: string, checked: boolean, onChange: (on: boolean) => void) {
  return node("toggle", { label, checked }, [], { change: value => onChange(value === true) });
}
export function Slider(label: string, value: number, onChange: (value: number) => void,
                       min = 0, max = 1) {
  if (!(min < max && value >= min && value <= max)) throw RangeError("Slider outside its range");
  return node("slider", { label, value, min, max }, [], { change: v => onChange(Number(v)) });
}

export type Wave = number | { base: number; amplitude: number; frequency: number; phase?: number };
export type Mesh = { columns: number; points: [Wave, Wave][]; colors: number[] };
export function MeshGradient({ columns, points, colors }: Mesh, options: Style = {}) {
  if (!Number.isInteger(columns) || columns < 2 || points.length < 2 * columns ||
      colors.length !== points.length || points.length % columns) throw Error("Invalid mesh dimensions");
  const coordinates = points.flat().map(p => typeof p === "number" ? { base: p } : p);
  return node("mesh", { ...options, columns, coordinates, colors });
}

// Optional, isolated local HTML. No native callbacks are exposed to the page.
export const WebView = (html: string, options: Style) => node("web", { ...options, html });

export type WindowOptions = { title: string; width: number; height: number; appearance?: "light" | "dark" };
export type UIEvent = { id: string; event: Event; value?: unknown };

export function describe(root: View) {
  const handlers = new Map<string, View["events"]>();
  function visit(view: View, id: string): object {
    if (view.events) handlers.set(id, view.events);
    return {
      id, kind: view.kind, props: view.props,
      children: view.children.map((child, i) => visit(child, id + "." + i)),
    };
  }
  return {
    tree: visit(root, "0"),
    dispatch({ id, event, value }: UIEvent) {
      const callback = handlers.get(id)?.[event];
      if (callback) callback(value);
    },
  };
}
