import { EventID, fieldID, kinds, type Kind, type Props } from "./schema";
import { encodeModule, encodeCommand, dispatchModule, type NativeDefinition } from "./modules";
import { Packet } from "./wire";
import { MenuOwner, type MenuBar } from "./menu";
import type { Wave } from "./components";
import type { Binding, BoundText } from "./bindings";
import type { Lifetime } from "./inspect/protocol";

export interface Input {
  id: number; event: number; number: number; second?: number; text: string;
  /** Inspector events have not changed the native control yet. */
  synthetic?: boolean;
}
export interface CommitStats {
  bytes: number; commands: number; properties: number; nodes: number;
  encodeMs: number; nativeMs: number;
}
export type Submit = (bytes: Uint8Array) => void;

const validate = process.env.NODE_ENV === "production" ? undefined :
  (require("./diagnostics") as typeof import("./diagnostics")).validateProps;

function label(value: unknown): string {
  if (Array.isArray(value)) return value.map(label).join("");
  if (value == null || typeof value === "boolean") return "";
  if (typeof value !== "string" && typeof value !== "number") throw Error("Expected text or a number");
  return String(value);
}

function nativeProps(kind: Kind, props: Props, editSequence = 0, editSequences?: Record<string, number>) {
  if (kind === "native") return encodeModule(props, editSequence, editSequences);
  validate?.(kind, props);
  const result: Props = {};
  for (const name in props) {
    if (name === "sourceLocation" || name === "menuBar" || name === "bindProps") continue;
    if (name === "ref" || name === "children" || name === "points" || name === "texture" || name.startsWith("on")) continue;
    if (name === "bind" && kind === "text") continue;
    if (!fieldID.has(name)) throw TypeError("Unknown native prop " + name);
    if (props[name] !== undefined) result[name] = props[name];
  }
  if (kind === "text") result.text = label(props.children ?? props.text);
  if (kind === "button") result.label = label(props.label ?? props.children);
  if (kind === "field" || kind === "toggle") {
    if (kind === "field") result.text = props.value ?? props.text;
    else result.checked = props.value ?? props.checked;
    delete result.value;
  }
  if (kind === "slider") {
    const min = Number(props.min ?? 0), max = Number(props.max ?? 1);
    if (!(min < max && Number(props.value) >= min && Number(props.value) <= max))
      throw RangeError("Slider outside its range");
  }
  if (kind === "mesh") {
    const coords = (props.points as Wave[][] | undefined)?.flat() ?? props.coordinates as Wave[];
    const columns = Number(props.columns);
    if (!Number.isInteger(columns) || columns < 2 || coords.length < 4 * columns ||
        coords.length !== (props.colors as number[]).length * 2 || coords.length % (2 * columns))
      throw Error("Invalid mesh dimensions");
    result.coordinates = coords.flatMap(p => typeof p === "number" ? [p,0,0,0] :
      [p.base, p.amplitude ?? 0, p.frequency ?? 0, p.phase ?? 0]);
  }
  if (kind === "metal") {
    if (props.onStats) result.indicator = true;
    if (props.onDrag) result.wantsDrag = true;
    if (props.onDragEnd) result.wantsDragEnd = true;
    if (props.orbitOffset !== undefined) {
      const offset = props.orbitOffset as number;
      if (!Number.isInteger(offset) || offset < 0 || offset > 14 ||
          ((props.uniforms as ArrayLike<number>)?.length ?? 0) < offset + 2)
        throw RangeError("orbitOffset requires two adjacent uniform slots within the first 16 floats");
    }
    const tex = props.texture as import("./components").MetalProps["texture"];
    if (tex) {
      if (![tex.width, tex.height].every(n => Number.isInteger(n) && n >= 1 && n <= 16384)
        || !(tex.pixels instanceof Uint8Array) || tex.pixels.length !== tex.width * tex.height)
        throw RangeError("Expected one byte per texel of an R8 texture");
      result.texWidth = tex.width;
      result.texHeight = tex.height;
      result.pixels = tex.pixels;
    }
    if (props.particles && (props.particles as Float32Array).length % 4)
      throw RangeError("Expected four floats per particle");
  }
  return result;
}

export class Instance {
  readonly id: number;
  parent?: Instance;
  // The renderer supplies the next sibling. Linked siblings make each
  // move O(1), even when a keyed sort moves thousands of rows in one commit.
  private first?: Instance;
  private last?: Instance;
  private prev?: Instance;
  private next?: Instance;
  private order?: Instance[];
  private editSequence = 0;
  private declare editSequences?: Record<string, number>;
  private pointer?: { x: number; y: number };
  get children() {
    if (!this.order) {
      const result: Instance[] = [];
      for (let child = this.first; child; child = child.next) result.push(child);
      this.order = result;
    }
    return this.order;
  }
  sentChildren: number[] = [];
  sent: Props = {};
  props: Props;
  readers?: Readers;
  hidden = false;
  private declare menu?: MenuOwner;
  private stageMenu(input: Props, props: Props) {
    if (input.menuBar === undefined && !this.menu) return;
    if (input.menuBar !== undefined && this.parent && this.parent !== this.tree.root)
      throw Error("menuBar belongs on the window root");
    const encoded = (this.menu ??= new MenuOwner()).prepare(input.menuBar as MenuBar | undefined);
    if (encoded !== undefined) props.menuBar = encoded;
  }
  accept() {
    this.sent = this.props;
    this.menu?.accept();
  }
  constructor(readonly tree: HostTree, readonly kind: Kind, public input: Props) {
    if (!kinds.includes(kind)) throw Error("Unsupported native view " + kind);
    if (tree.nextId > 0xffffffff) throw RangeError("Native handle space exhausted");
    this.id = tree.nextId++;
    this.props = nativeProps(kind, input);
    this.readers = readers(kind, input);
    this.stageMenu(input, this.props);
  }
  update(input: Props) {
    const next = nativeProps(this.kind, input, this.editSequence, this.editSequences);
    if (this.kind === "native" && this.props.nativeType !== next.nativeType)
      throw Error("Remount to change native component type");
    const group = readers(this.kind, input);
    this.stageMenu(input, next);
    this.readers = group;
    this.props = next;
    this.input = input;
    if (this.hidden) this.props.hidden = true;
    this.tree.changed.add(this);
  }
  private unlink(child: Instance) {
    if (child.prev) child.prev.next = child.next;
    else this.first = child.next;
    if (child.next) child.next.prev = child.prev;
    else this.last = child.prev;
    child.parent = child.prev = child.next = undefined;
    this.order = undefined;
  }
  add(child: Instance, before?: Instance, initial = false) {
    if (child.props.menuBar !== undefined && this !== this.tree.root)
      throw Error("menuBar belongs on the window root");
    if (child.tree !== this.tree) throw Error("Cannot mix native views from different roots");
    if (this.kind === "native" && !(this.input.definition as { children?: boolean }).children)
      throw Error("This native component cannot contain children");
    if (child.parent && child.parent !== this) throw Error("A native child cannot have two parents");
    if (before && before.parent !== this) throw Error("Unknown sibling");
    if (child === before) return;
    if (child.parent) this.unlink(child);
    child.parent = this;
    child.prev = before ? before.prev : this.last;
    child.next = before;
    if (child.prev) child.prev.next = child;
    else this.first = child;
    if (before) before.prev = child;
    else this.last = child;
    this.order = undefined;
    if (!initial) this.tree.structural.add(this);
  }
  remove(child: Instance) {
    if (child.parent !== this) return;
    this.unlink(child);
    this.tree.structural.add(this);
    this.tree.detached.add(child);
  }
  isMounted() {
    if (this.tree.mounted.get(this.id) !== this) return false;
    let root: Instance = this;
    while (root.parent) root = root.parent;
    return root === this.tree.root;
  }

  command(name: string, ...args: unknown[]) {
    this.tree.enqueueCommand(this, name, args);
  }

  // Input controls already changed in AppKit. Compare against that value, so
  // controlled inputs can reject an edit even if their prop didn't change.
  dispatch({ event, number, second = 0, text, synthetic }: Input) {
    const invoke = (key: string, ...args: unknown[]) => {
      const handler = this.input[key];
      if (typeof handler === "function") handler(...args);
    };
    const change = (key: string, value: unknown, handler = "onChange") => {
      if (!synthetic && (handler === "onChange" || this.props[key] !== undefined)) {
        this.sent = { ...this.sent, [key]: value };
        this.tree.changed.add(this);
      }
      invoke(handler, value);
    };
    switch (event) {
      case EventID.menuCommand:
        if (this.isMounted()) this.menu?.dispatch(text, number);
        return;
      case EventID.native:
        if (this.kind === "native") {
          const spec = this.input.definition as NativeDefinition;
          if (spec.textInput || spec.bindings) {
            return dispatchModule(this.input, text, key => {
              if (!Number.isSafeInteger(second) || !this.isMounted()) return;
              if (key !== undefined) {
                const edits = this.editSequences ??= Object.create(null) as Record<string, number>;
                if (second <= (edits[key] ?? 0)) return;
                edits[key] = second;
                // A controlled view may decline an edit without re-rendering.
                // Acknowledge it even if the original value is unchanged.
                const { nativeConfig } = encodeModule(this.input, 0, edits);
                this.props = { ...this.props, nativeConfig };
                this.tree.changed.add(this);
                return { revision: second, isCurrent: () => edits[key] === second && this.isMounted() };
              }
              if (second <= this.editSequence) return;
              this.editSequence = second;
              const reset = this.input.reset;
              return { revision: second, isCurrent: () =>
                second === this.editSequence && reset === this.input.reset && this.isMounted() };
            });
          }
          if (second && this.input.revision !== second) return;
          return dispatchModule(this.input, text);
        }
        return;
      case EventID.press: return invoke("onPress");
      case EventID.submit: return invoke("onSubmit");
      case EventID.text: return change("text", text);
      case EventID.toggle:
        if (this.kind === "sidebar") return change("collapsed", !!number, "onCollapsedChange");
        if (this.kind === "sidebarItem" || this.kind === "sidebarSection")
          return change("expanded", !!number, "onExpandedChange");
        return change("checked", !!number);
      case EventID.slider: return change("value", number);
      case EventID.message: return invoke("onMessage", text);
      case EventID.dragStart:
      case EventID.drag: {
        const last = event === EventID.dragStart ? {x:number, y:second} : this.pointer ?? {x:.5, y:.5};
        this.pointer = { x:number, y:second };
        return invoke("onDrag", { ...this.pointer, dx:number-last.x, dy:second-last.y });
      }
      case EventID.dragEnd:
        this.pointer = undefined;
        return invoke("onDragEnd", { x: number, y: second });
      case EventID.capture: return invoke("onCapture", text);
      case EventID.range: return invoke("onRange", { first: number, count: second });
      case EventID.stats: return invoke("onStats", number, second);
      case EventID.error: return invoke("onError", text);
    }
  }
}

// Renderer commits consume pending bindings, too. A microtask is needed
// only when an external data source changes without a renderer commit.
const pending = new Set<HostTree>();
let depth = 0, scheduled = false;

function drain() {
  for (const tree of [...pending]) if (pending.has(tree)) tree.flush();
}

function schedule(tree: HostTree) {
  pending.add(tree);
  if (depth || scheduled) return;
  scheduled = true;
  queueMicrotask(() => { scheduled = false; drain(); });
}

/** Flush pending direct bindings when the outermost synchronous batch ends. */
export function batchBindings<T>(work: () => T): T {
  depth++;
  try { return work(); }
  finally { if (!--depth && pending.size) drain(); }
}

type Source = Binding<unknown>;
type Target = "disabled" | "selected" | "opacity";
type Readers = {
  text?: Binding<BoundText>;
  fields: [Target, Source][];
  sources: Source[];
};
type Subscription = { stop: () => void };

function readers(kind: Kind, input: Props): Readers | undefined {
  const layout = kind === "native" ? input.layout as Props | undefined : input;
  const group = layout?.bindProps;
  const text = kind === "text" ? input.bind as Binding<BoundText> | undefined : undefined;
  if (group === undefined && text === undefined) return;
  const result: Readers = { text, fields: [], sources: text ? [text] : [] };
  if (group !== undefined) {
    if (!group || typeof group !== "object" || Array.isArray(group)) throw TypeError("Expected a bindProps object");
    for (const [key, source] of Object.entries(group)) {
      if (key !== "disabled" && key !== "opacity" &&
          !(key === "selected" && (kind === "button" || kind === "action")))
        throw TypeError("Unsupported binding " + kind + "." + key);
      if (source === undefined) continue;
      if (layout?.[key] !== undefined) throw TypeError("Two writers for " + kind + "." + key);
      if (typeof source?.get !== "function" || typeof source.subscribe !== "function")
        throw TypeError("Expected a binding for " + kind + "." + key);
      result.fields.push([key, source]);
      if (!result.sources.includes(source)) result.sources.push(source);
    }
  }
  return result;
}

function sample(node: Instance, readers: Readers) {
  const result = readers.text !== undefined ? textProps(node, readers.text) : { ...node.props };
  for (const [key, source] of readers.fields) {
    if (key === "opacity" && readers.text !== undefined && result.opacity !== undefined)
      throw TypeError("Two writers for Text.opacity");
    const value = source.get();
    if (key === "opacity" ? typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1 :
        typeof value !== "boolean")
      throw RangeError("Invalid bound " + node.kind + "." + key);
    result[key] = value;
  }
  return result;
}

// A binding never owns the input object. Start from the normalized display
// props and restore static values when an optional dynamic key disappears.
function textProps(node: Instance, source: Binding<BoundText>) {
  if (node.input.children != null || node.input.text != null)
    throw TypeError("Text cannot have both children and a binding");
  if (typeof source?.get !== "function" || typeof source.subscribe !== "function")
    throw TypeError("Expected a Text binding");
  const value = source.get();
  const fields = value && typeof value === "object" ? value : undefined;
  if (fields) for (const key in fields) {
    if (key !== "text" && key !== "color" && key !== "opacity")
      throw TypeError("Unsupported bound Text property " + key);
  }
  const text = fields ? fields.text : value;
  if (typeof text !== "number" && typeof text !== "string")
    throw TypeError("A Text binding must provide a string or number");
  const props: Props = { ...node.props, text: String(text) };
  for (const key of ["color", "opacity"] as const) {
    const next = fields?.[key];
    if (next !== undefined && node.input[key] !== undefined)
      throw TypeError("Two writers for Text." + key);
    if (next !== undefined) {
      if (key === "color" ? !Number.isInteger(next) || next < 0 || next > 0xffffff :
          !Number.isFinite(next) || next < 0 || next > 1)
        throw RangeError("Invalid bound Text." + key);
      props[key] = next;
    } else if (node.input[key] === undefined) delete props[key];
  }
  return props;
}

export class HostTree {
  nextId = 0;
  root = new Instance(this, "root", {});
  mounted = new Map<number, Instance>([[0, this.root]]);
  changed = new Set<Instance>();
  structural = new Set<Instance>();
  detached = new Set<Instance>();
  private packet = new Packet();
  private calls?: { target: Instance; payload: string }[];
  private subscriptions = new Map<Instance, Map<Source, Subscription>>();
  private committing = false;
  private replacement?: { previous?: Instance };
  private deferred = new Set<Instance>();
  /** The accepted packet is borrowed until the next flush. */
  onCommit?: (stats: CommitStats, packet: Uint8Array, lifetime?: Lifetime) => void;
  traceLifetime = false;
  private removed = 0;

  constructor(readonly submit: Submit, private report: (error: unknown) => void) {}

  /** Queue one microtask commit for imperative updates. */
  invalidate() { schedule(this); }

  enqueueCommand(target: Instance, name: string, args: unknown[]) {
    if (target.tree !== this || target.kind !== "native" || !target.isMounted())
      throw Error("Native command requires a mounted view");
    const payload = encodeCommand(target.input.definition as NativeDefinition, name, args);
    (this.calls ??= []).push({ target, payload });
    schedule(this);
  }

  private observe(node: Instance, group?: Readers, justMounted = false) {
    let active = this.subscriptions.get(node);
    if (active) {
      for (const [source, watch] of active) if (!group?.sources.includes(source)) {
        active.delete(source);
        try { watch.stop(); } catch (error) { this.report(error); }
      }
      if (!active.size) this.subscriptions.delete(node);
    }
    if (!group?.sources.length) return;
    if (!active?.size) this.subscriptions.set(node, active = new Map());
    for (const source of group.sources) {
      if (active.has(source)) continue;
      try {
        const watch: Subscription = { stop: () => {} };
        watch.stop = source.subscribe(() => {
          if (this.subscriptions.get(node)?.get(source) !== watch || !node.readers?.sources.includes(source)) return;
          if (this.committing) this.deferred.add(node);
          else { this.changed.add(node); schedule(this); }
        });
        active.set(source, watch);
      } catch (error) { this.report(error); }
    }
    // Sources may change between encoding a creation and subscribing.
    if (justMounted) try {
      const next = sample(node, group);
      if (next.text !== node.sent.text || next.color !== node.sent.color ||
          group.fields.some(([key]) => next[key] !== node.sent[key]) || next.opacity !== node.sent.opacity)
        this.deferred.add(node);
    } catch (error) { this.report(error); }
  }

  private create(node: Instance, pending: Instance[]) {
    if (this.mounted.has(node.id)) return;
    for (const child of node.children) this.create(child, pending);
    node.sentChildren = node.children.map(x => x.id);
    if (node.readers) node.props = sample(node, node.readers);
    this.packet.create(node.id, node.kind, node.props, node.sentChildren);
    pending.push(node);
  }
  private forget(node: Instance) {
    if (this.mounted.delete(node.id) && this.traceLifetime) this.removed++;
    if (this.subscriptions.size) this.observe(node);
    for (const child of node.children) this.forget(child);
  }

  flush() {
    if (this.committing) return;
    pending.delete(this);
    if (!this.changed.size && !this.structural.size && !this.calls) return;
    this.committing = true;
    try { this.commit(); }
    finally {
      this.committing = false;
      // Preserve notifications raised synchronously inside submit/subscribe.
      if (this.deferred.size) {
        for (const node of this.deferred) if (this.mounted.has(node.id)) this.changed.add(node);
        this.deferred.clear();
        if (this.changed.size) schedule(this);
      }
    }
  }

  /** Swap an imperative root as one transaction. The old callbacks and
   * subscriptions stay live until Swift has accepted the replacement. */
  installRoot(next: Instance) {
    if (this.committing || this.replacement || next.parent || next.tree !== this)
      throw Error("Cannot install this view root");
    const previous = this.root.children[0];
    if (previous) {
      this.root.remove(previous);
      this.detached.delete(previous);
    }
    this.root.add(next);
    this.replacement = { previous };
    try { this.flush(); }
    finally {
      this.replacement = undefined;
      if (!this.mounted.has(next.id)) {
        this.root.remove(next);
        this.detached.delete(next);
        if (previous) this.root.add(previous);
        this.structural.delete(this.root);
      }
    }
  }

  // Stage changes until Swift accepts the packet. A retry samples each
  // binding again against the last accepted values, including on mount.
  private commit() {
    const t = performance.now();
    const packet = this.packet;
    const created: Instance[] = [];
    const edits: [Instance, number[]][] = [];
    packet.reset();
    // One attempt per batch. A later retry may resend durable state, never
    // effects from a failed transaction or from a previous view lifetime.
    const calls = this.calls;
    this.calls = undefined;
    // Deleted callback targets must never be invoked, even after a bad edit.
    for (const node of this.detached) if (!node.parent) this.forget(node);
    this.detached.clear();
    let encoded = t, nativeMs = 0, data: Uint8Array | undefined;
    try {
      if (this.root.children.length > 1 && this.root.children.some(child => child.props.menuBar !== undefined))
        throw Error("menuBar requires a single window root");
      for (const parent of this.structural) {
        if (!this.mounted.has(parent.id) || (this.replacement && parent !== this.root)) continue;
        for (const child of parent.children) this.create(child, created);
        const ids = parent.children.map(x => x.id);
        packet.splice(parent.id, parent.sentChildren, ids);
        edits.push([parent,ids]);
      }
      for (const node of this.changed) {
        if (this.replacement || !this.mounted.has(node.id)) continue;
        // Already mounted. Switch the reader before sampling so a new value
        // can also retry a rejected replacement, even if React stays idle.
        if (node.readers || this.subscriptions.has(node)) this.observe(node, node.readers);
        if (node.readers) node.props = sample(node, node.readers);
        packet.patch(node.id, node.sent, node.props);
      }
      if (calls) for (const { target, payload } of calls) {
        if (target.isMounted()) packet.invoke(target.id, payload);
      }
      if (packet.commands) {
        data = packet.finish();
        encoded = performance.now();
        this.submit(data);
        nativeMs = performance.now() - encoded;
      }
    } catch (error) {
      if (this.replacement) throw error;
      this.report(error);
      return;
    }
    if (this.replacement?.previous) this.forget(this.replacement.previous);
    let lifetime: Lifetime | undefined;
    if (this.traceLifetime && data) {
      const replaced: Lifetime["replaced"] = [];
      // An old and a newly created handle occupy the same slot. A keyed
      // reorder, where both handles remain live, is not a replacement.
      if (this.removed && created.length) for (const [parent, ids] of edits) {
        for (let i = 0; i < Math.min(ids.length, parent.sentChildren.length) && replaced.length < 32; i++) {
          const old = parent.sentChildren[i], next = ids[i];
          if (old !== next && !this.mounted.has(old) && !this.mounted.has(next))
            replaced.push({ old, next, parent: parent.id });
        }
      }
      lifetime = { mounts: created.length, unmounts: this.removed, replaced };
      this.removed = 0;
    }
    for (const node of created) {
      this.mounted.set(node.id, node);
      node.accept();
      if (node.readers) this.observe(node, node.readers, true);
    }
    for (const [parent, ids] of edits) parent.sentChildren = ids;
    for (const node of this.changed) node.accept();
    this.changed.clear();
    this.structural.clear();
    if (data) this.onCommit?.({
      bytes: data.length, properties: packet.properties, commands: packet.commands,
      nodes: this.mounted.size - 1, encodeMs: encoded - t, nativeMs,
    }, data, lifetime);
  }
}
