import { ModuleView, defineNativeView, type NativeLayout, type NativeProps, type View } from "@foreign-views/core";

// Bun can keep module initializers for lazy imports even when every control
// is removed. The dependency-free native IDs track only live definitions.
import { stackTag } from "./tags/stack";
import { splitTag } from "./tags/split";
import { labelTag } from "./tags/label";
import { buttonTag } from "./tags/button";
import { segmentsTag } from "./tags/segments";
import { openTag } from "./tags/open";
import { searchTag } from "./tags/search";
import { editorTag } from "./tags/editor";
import { dividerTag } from "./tags/divider";
import { spacerTag } from "./tags/spacer";
import { symbolTag } from "./tags/symbol";

export const stack = /* @__PURE__ */ defineNativeView({
  name: stackTag, children: true,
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

export const split = /* @__PURE__ */ defineNativeView({
  name: splitTag, children: true,
  props: { vertical: "boolean?", position: "number?" }, events: {},
});
export class NSSplitView extends ModuleView<typeof split> {
  constructor(views: readonly View[], options: NativeProps<typeof split> = {}) { super(split, options, views); }
}

export const label = /* @__PURE__ */ defineNativeView({
  name: labelTag, props: {
    text: "string", size: "number?", weight: "string?", secondary: "boolean?", color: "integer?",
    mono: "boolean?", truncate: "boolean?", selectable: "boolean?", lines: "integer?",
  }, events: {},
});
export class NSTextField extends ModuleView<typeof label> {
  constructor(options: NativeProps<typeof label>) { super(label, options); }
  get stringValue() { return this.props.text; }
  set stringValue(text: string) { this.set({ text }); }
}

export const button = /* @__PURE__ */ defineNativeView({
  name: buttonTag, props: { title: "string", symbol: "string?", prominent: "boolean?",
    shortcut: "string?", borderless: "boolean?" }, events: { onPress: "void" },
});
export class NSButton extends ModuleView<typeof button> {
  constructor(options: NativeProps<typeof button>) { super(button, options); }
}

export const segments = /* @__PURE__ */ defineNativeView({
  name: segmentsTag,
  props: { labels: "string[]", selected: "integer", revision: "integer" }, events: { onChange: "integer" },
});

type SegmentOptions = Omit<NativeProps<typeof segments>, "selected" | "revision"> & { selected?: number };

function checkedLabels(labels: readonly string[], selected: number, previous?: readonly string[]): readonly string[] {
  if (!Array.isArray(labels) || labels.length > 64 || !Number.isInteger(selected) ||
      selected < 0 || selected >= labels.length)
    throw RangeError("Expected a valid selection and 1–64 segments");
  if (labels === previous) return labels;
  const copy: string[] = [...labels];
  if (copy.some(label => typeof label !== "string" || !label.isWellFormed()))
    throw TypeError("Expected well-formed segment labels");
  if (copy.length === previous?.length && copy.every((value, i) => value === previous[i])) return previous;
  return Object.freeze(copy);
}

export class NSSegmentedControl extends ModuleView<typeof segments> {
  constructor({ labels, selected = 0, ...options }: SegmentOptions) {
    super(segments, { ...options, labels: checkedLabels(labels, selected), selected, revision: 1 });
  }

  override set(patch: Partial<SegmentOptions>) {
    if ("revision" in patch) throw Error("Segment revisions are managed by the control");
    if (!("labels" in patch || "selected" in patch)) return super.set(patch);
    const { labels, selected } = { ...this.props, ...patch };
    const next = checkedLabels(labels, selected, this.props.labels);
    // An index from the previous label order must never reach the new handler.
    const revision = next === this.props.labels ? this.props.revision : this.props.revision + 1;
    if (!Number.isSafeInteger(revision)) throw RangeError("Segment revision exhausted");
    return super.set({ ...patch, labels: next, revision });
  }
}

export const openButton = /* @__PURE__ */ defineNativeView({
  name: openTag, props: { title: "string", symbol: "string?", shortcut: "string?" },
  events: { onOpen: "string" }, commands: { choose: "void" },
});
/** Presents a single-file NSOpenPanel as a sheet after an explicit user action. */
export class OpenFileButton extends ModuleView<typeof openButton> {
  constructor(options: NativeProps<typeof openButton>) { super(openButton, options); }
  choose() { this.command("choose"); }
}

export const search = /* @__PURE__ */ defineNativeView({
  name: searchTag, textInput: true,
  props: { placeholder: "string?", value: "string?", focusToken: "integer?", reset: "integer?" },
  events: { onChange: "string", onSubmit: "string" },
});
export class NSSearchField extends ModuleView<typeof search> {
  constructor(options: NativeProps<typeof search> = {}) { super(search, options); }
  focus() { return this.set({ focusToken: (this.props.focusToken ?? 0) + 1 }); }
  replace(value: string) { return this.set({ value, reset: (this.props.reset ?? 0) + 1 }); }
}

export const editor = /* @__PURE__ */ defineNativeView({
  name: editorTag, textInput: true, props: { text: "string", editable: "boolean?", mono: "boolean?",
    size: "number?", padding: "number?", background: "integer?", reset: "integer?" },
  events: { onChange: "string" },
});
export class NSTextView extends ModuleView<typeof editor> {
  constructor(options: NativeProps<typeof editor>) { super(editor, options); }
  replace(text: string) { return this.set({ text, reset: (this.props.reset ?? 0) + 1 }); }
  get string() { return this.props.text; }
  set string(text: string) { this.set({ text }); }
}

export const divider = /* @__PURE__ */ defineNativeView({
  name: dividerTag, props: { vertical: "boolean?" }, events: {},
});
export class NSDivider extends ModuleView<typeof divider> {
  constructor(vertical = false) { super(divider, { vertical }); }
}

export const spacer = /* @__PURE__ */ defineNativeView({ name: spacerTag, props: {}, events: {} });
export class NSSpacer extends ModuleView<typeof spacer> {
  constructor(layout: NativeLayout = {}) { super(spacer, { layout: { grow: true, ...layout } }); }
}

export const symbol = /* @__PURE__ */ defineNativeView({
  name: symbolTag, props: { icon: "string", size: "number?", color: "integer?" }, events: {},
});
export class NSImageView extends ModuleView<typeof symbol> {
  constructor(options: NativeProps<typeof symbol>) { super(symbol, options); }
}
