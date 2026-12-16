import { kindsByName } from "../components";
import { EventID, fieldID, kinds, type Kind } from "../schema";
import type { HostTree, Input, Instance } from "../tree";
import { RequestError, type Action, type Detail, type Page, type Row } from "./protocol";

const componentNames = new Map<Kind, string>(
  Object.entries(kindsByName).map(([name, kind]) => [kind, name.toLowerCase()]),
);

export function shortLabel(value: unknown) {
  if (typeof value !== "string") return;
  return value.slice(0, 100).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, " ").trim() || undefined;
}

function label(node: Instance) {
  switch (node.kind) {
    case "native":
      if (node.sent.nativeType === "appkit.button@1") return shortLabel(node.input.title);
      break;
    case "toolbar": return shortLabel(node.sent.title);
    case "sidebarItem": case "sidebarSection":
    case "button": case "action": case "field": case "toggle": case "slider": case "menu":
      return shortLabel(node.sent.label);
  }
}

function actions(node: Instance): Action[] {
  const input = node.input;
  switch (node.kind) {
    case "native":
      // Only the built-in button has a synthetic press. Never accept an
      // arbitrary event name or expose an app-owned module's configuration.
      return node.sent.nativeType === "appkit.button@1" && typeof input.onPress === "function" ? ["press"] : [];
    case "sidebar": return typeof input.onCollapsedChange === "function" ? ["toggle"] : [];
    case "sidebarItem": case "sidebarSection": {
      const result: Action[] = [];
      if (typeof input.onPress === "function") result.push("press");
      if (typeof input.onExpandedChange === "function") result.push("toggle");
      return result;
    }
    case "button": case "action": return typeof input.onPress === "function" ? ["press"] : [];
    case "slider": case "toggle": return typeof input.onChange === "function" ? [node.kind] : [];
    case "field": {
      const result: Action[] = [];
      if (typeof input.onChange === "function") result.push("text");
      if (typeof input.onSubmit === "function") result.push("submit");
      return result;
    }
    default: return [];
  }
}

function hidden(node: Instance) {
  return node.hidden || node.sent.hidden === true || node.sent.opacity === 0;
}

function row(node: Instance, depth: number, disabled: boolean, invisible: boolean, labels: boolean): Row {
  return {
    id: node.id, kind: node.kind, parent: node.parent?.id ?? null, children: node.sentChildren.length, depth,
    disabled, hidden: invisible, actions: actions(node), label: labels ? label(node) : undefined,
  };
}

export function findNode(tree: HostTree, id: unknown) {
  const node = typeof id === "number" && tree.mounted.get(id);
  if (!node) throw new RequestError("No mounted element with that ID");
  return node;
}

function location(raw: unknown): Detail["source"] {
  if (typeof raw !== "string" || raw.length > 225) return;
  const match = /^([a-zA-Z0-9_.\/ -]+\.[jt]sx):([1-9][0-9]{0,7}):([1-9][0-9]{0,6})$/.exec(raw);
  if (!match || match[1].split("/").some(p => !p || p === ".." || p === ".")) return;
  return { file: match[1], line: Number(match[2]), column: Number(match[3]) };
}

export function detail(node: Instance, labels: boolean, sources = false): Detail {
  let depth = 0, disabled = node.sent.disabled === true, invisible = hidden(node);
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (parent.parent) depth++;
    disabled ||= parent.sent.disabled === true;
    invisible ||= hidden(parent);
  }
  const result = row(node, depth, disabled, invisible, labels);
  const props: Detail["props"] = {};
  // Never serialize the input object or callbacks. Unknown types are withheld.
  for (const key in node.sent) {
    if (!fieldID.has(key)) continue;
    const value = node.sent[key];
    if (typeof value === "number" || typeof value === "boolean") props[key] = value;
    else if (key === "label" && result.label) props[key] = result.label;
    else if (Array.isArray(value) || ArrayBuffer.isView(value)) props[key] = "[buffer]";
    else if (value != null) props[key] = "[redacted]";
  }
  return { ...result, props, source: sources ? location(node.input.sourceLocation) : undefined };
}

export function page(tree: HostTree, labels: boolean, limit: number, offset: number, kind?: string, search?: string): Page {
  if (!Number.isSafeInteger(offset) || offset < 0) throw new RequestError("Invalid offset");
  if (kind !== undefined && !kinds.includes(kind as Kind)) throw new RequestError("Unknown native kind");
  if (search !== undefined && (typeof search !== "string" || search.length > 100))
    throw new RequestError("Expected a search string of at most 100 characters");
  const query = search?.trim().toLowerCase();
  const id = query && /^#?\d+$/.test(query) ? Number(query.replace("#", "")) : undefined;
  const nodes: Row[] = [];
  let total = 0;
  // Preorder by committed children rather than creation order. Keep only one
  // cursor per level, even for a list with thousands of mounted siblings.
  const stack = [{ parent: tree.root, index: 0, disabled: false, invisible: false }];
  while (stack.length) {
    const frame = stack[stack.length - 1];
    if (frame.index === frame.parent.sentChildren.length) { stack.pop(); continue; }
    const node = tree.mounted.get(frame.parent.sentChildren[frame.index++]);
    if (!node) continue;
    const disabled = frame.disabled || node.sent.disabled === true;
    const invisible = frame.invisible || hidden(node);
    const matches = !query || (id !== undefined ? node.id === id :
      node.kind.includes(query) || componentNames.get(node.kind)?.includes(query) ||
      (labels && label(node)?.toLowerCase().includes(query)));
    if ((!kind || node.kind === kind) && matches) {
      total++;
      if (total > offset && nodes.length < limit)
        nodes.push(row(node, stack.length - 1, disabled, invisible, labels));
    }
    if (!kind && !query && nodes.length === limit) return { nodes, total: tree.mounted.size - 1 };
    if (node.sentChildren.length) stack.push({ parent: node, index: 0, disabled, invisible });
  }
  return { nodes, total };
}

export function inputFor(node: Instance, cmd: Action, value: unknown): Input {
  const target = detail(node, false);
  if (target.disabled || target.hidden) throw new RequestError("Element is disabled or hidden");
  if (!target.actions.includes(cmd)) throw new RequestError("Unsupported action for this element");
  let number = 0, text = "";
  switch (cmd) {
    case "submit": case "press":
      if (value !== undefined) throw new RequestError("This action takes no value");
      break;
    case "text":
      if (typeof value !== "string" || value.length > 4096) throw new RequestError("Expected up to 4096 text characters");
      text = value;
      break;
    case "toggle":
      if (typeof value !== "boolean") throw new RequestError("Expected a boolean toggle value");
      number = +value;
      break;
    case "slider":
      if (typeof value !== "number" || !Number.isFinite(value) ||
          value < Number(node.sent.min ?? 0) || value > Number(node.sent.max ?? 1))
        throw new RequestError("Slider value outside its range");
      number = value;
      break;
  }
  if (node.kind === "native" && cmd === "press")
    return { id: node.id, event: EventID.native, number, text: '{"name":"onPress"}', synthetic: true };
  return { id: node.id, event: EventID[cmd], number, text, synthetic: true };
}
