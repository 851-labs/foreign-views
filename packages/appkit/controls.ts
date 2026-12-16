import { ModuleView, defineNativeView, type NativeLayout, type NativeProps, type View } from "@foreign-views/core";

export const stack = defineNativeView({
  name: "appkit.stack@1", children: true,
  props: {
    vertical: "boolean?", spacing: "number?", padding: "number?", horizontalInset: "number?",
    verticalInset: "number?", accessibilityGroup: "boolean?", align: "string?", background: "integer?", radius: "number?",
  }, events: {},
});
export type StackOptions = Omit<NativeProps<typeof stack>, "align"> & { align?: "fill" | "leading" | "center" | "trailing" };
export class NSStackView extends ModuleView<typeof stack> {
  constructor(views: readonly View[], options: StackOptions = {}) { super(stack, options, views); }
}
export function row(views: readonly View[], options: StackOptions = {}) {
  return new NSStackView(views, { ...options, vertical: false });
}
export function column(views: readonly View[], options: StackOptions = {}) {
  return new NSStackView(views, { ...options, vertical: true });
}

export const split = defineNativeView({
  name: "appkit.split@1", children: true,
  props: { vertical: "boolean?", position: "number?" }, events: {},
});
export class NSSplitView extends ModuleView<typeof split> {
  constructor(views: readonly View[], options: NativeProps<typeof split> = {}) { super(split, options, views); }
}

export const label = defineNativeView({
  name: "appkit.label@1", props: {
    text: "string", size: "number?", weight: "string?", secondary: "boolean?", color: "integer?",
    mono: "boolean?", truncate: "boolean?", selectable: "boolean?", lines: "integer?",
  }, events: {},
});
export class NSTextField extends ModuleView<typeof label> {
  constructor(options: NativeProps<typeof label>) { super(label, options); }
  get stringValue() { return this.props.text; }
  set stringValue(text: string) { this.set({ text }); }
}

export const button = defineNativeView({
  name: "appkit.button@1", props: { title: "string", symbol: "string?", prominent: "boolean?",
    shortcut: "string?", borderless: "boolean?" }, events: { onPress: "void" },
});
export class NSButton extends ModuleView<typeof button> {
  constructor(options: NativeProps<typeof button>) { super(button, options); }
}

export const segments = defineNativeView({
  name: "appkit.segments@1", props: { labels: "string", selected: "integer" }, events: { onChange: "integer" },
});
export class NSSegmentedControl extends ModuleView<typeof segments> {
  constructor({ labels, selected = 0, ...options }: Omit<NativeProps<typeof segments>, "labels" | "selected"> &
              { labels: readonly string[]; selected?: number }) {
    if (!Number.isInteger(selected) || selected < 0 || selected >= labels.length || labels.length > 64)
      throw RangeError("Expected a valid selection and 1–64 segments");
    super(segments, { ...options, labels: JSON.stringify(labels), selected });
  }
}

export const openButton = defineNativeView({
  name: "appkit.open@1", props: { title: "string", symbol: "string?", shortcut: "string?" },
  events: { onOpen: "string" }, commands: { choose: "void" },
});
/** Presents a single-file NSOpenPanel as a sheet after an explicit user action. */
export class OpenFileButton extends ModuleView<typeof openButton> {
  constructor(options: NativeProps<typeof openButton>) { super(openButton, options); }
  choose() { this.command("choose"); }
}

export const search = defineNativeView({
  name: "appkit.search@2", textInput: true,
  props: { placeholder: "string?", value: "string?", focusToken: "integer?", reset: "integer?" },
  events: { onChange: "string", onSubmit: "string" },
});
export class NSSearchField extends ModuleView<typeof search> {
  constructor(options: NativeProps<typeof search> = {}) { super(search, options); }
  focus() { return this.set({ focusToken: (this.props.focusToken ?? 0) + 1 }); }
  replace(value: string) { return this.set({ value, reset: (this.props.reset ?? 0) + 1 }); }
}

export const editor = defineNativeView({
  name: "appkit.editor@2", textInput: true, props: { text: "string", editable: "boolean?", mono: "boolean?",
    size: "number?", padding: "number?", background: "integer?", reset: "integer?" },
  events: { onChange: "string" },
});
export class NSTextView extends ModuleView<typeof editor> {
  constructor(options: NativeProps<typeof editor>) { super(editor, options); }
  replace(text: string) { return this.set({ text, reset: (this.props.reset ?? 0) + 1 }); }
  get string() { return this.props.text; }
  set string(text: string) { this.set({ text }); }
}

export const divider = defineNativeView({
  name: "appkit.divider@1", props: { vertical: "boolean?" }, events: {},
});
export class NSDivider extends ModuleView<typeof divider> {
  constructor(vertical = false) { super(divider, { vertical }); }
}

export const spacer = defineNativeView({ name: "appkit.spacer@1", props: {}, events: {} });
export class NSSpacer extends ModuleView<typeof spacer> {
  constructor(layout: NativeLayout = {}) { super(spacer, { layout: { grow: true, ...layout } }); }
}

export const symbol = defineNativeView({
  name: "appkit.symbol@1", props: { icon: "string", size: "number?", color: "integer?" }, events: {},
});
export class NSImageView extends ModuleView<typeof symbol> {
  constructor(options: NativeProps<typeof symbol>) { super(symbol, options); }
}
