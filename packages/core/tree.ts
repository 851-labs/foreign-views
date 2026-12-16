import { EventID, fieldID, kinds, type Kind, type Props } from "./schema";
import { Packet } from "./wire";
import type { Wave } from "./components";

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

function label(value: unknown): string {
  if (Array.isArray(value)) return value.map(label).join("");
  if (value == null || typeof value === "boolean") return "";
  if (typeof value !== "string" && typeof value !== "number") throw Error("Expected text or a number");
  return String(value);
}

function nativeProps(kind: Kind, props: Props) {
  const result: Props = {};
  for (const name in props) {
    if (name === "ref" || name === "children" || name === "points" || name === "texture" || name.startsWith("on")) continue;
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
  hidden = false;
  constructor(readonly tree: HostTree, readonly kind: Kind, public input: Props) {
    if (!kinds.includes(kind)) throw Error("Unsupported native view " + kind);
    this.id = tree.nextId++;
    this.props = nativeProps(kind, input);
  }
  update(input: Props) {
    this.props = nativeProps(this.kind, input);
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
  // Input controls already changed in AppKit. Compare against that value, so
  // controlled inputs can reject an edit even if their prop didn't change.
  dispatch({ event, number, second = 0, text, synthetic }: Input) {
    const invoke = (key: string, ...args: unknown[]) => {
      const handler = this.input[key];
      if (typeof handler === "function") handler(...args);
    };
    const change = (key: string, value: unknown) => {
      if (!synthetic) {
        this.sent = { ...this.sent, [key]: value };
        this.tree.changed.add(this);
      }
      invoke("onChange", value);
    };
    switch (event) {
      case EventID.press: return invoke("onPress");
      case EventID.submit: return invoke("onSubmit");
      case EventID.text: return change("text", text);
      case EventID.toggle: return change("checked", !!number);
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

export class HostTree {
  nextId = 0;
  root = new Instance(this, "root", {});
  mounted = new Map<number, Instance>([[0, this.root]]);
  changed = new Set<Instance>();
  structural = new Set<Instance>();
  detached = new Set<Instance>();
  private packet = new Packet();
  /** The accepted packet is borrowed until the next flush. */
  onCommit?: (stats: CommitStats, packet: Uint8Array) => void;

  constructor(readonly submit: Submit, private report: (error: unknown) => void) {}

  private create(node: Instance, pending: Instance[]) {
    if (this.mounted.has(node.id)) return;
    for (const child of node.children) this.create(child, pending);
    node.sentChildren = node.children.map(x => x.id);
    this.packet.create(node.id, node.kind, node.props, node.sentChildren);
    pending.push(node);
  }
  private forget(node: Instance) {
    this.mounted.delete(node.id);
    for (const child of node.children) this.forget(child);
  }

  // Only inspect the parents and properties marked by the renderer. Stage changes until
  // Swift accepts the packet so a failed edit can be fixed by the next commit.
  flush() {
    if (!this.changed.size && !this.structural.size) return;
    const t = performance.now();
    const packet = this.packet;
    const created: Instance[] = [];
    const edits: [Instance, number[]][] = [];
    packet.reset();
    // Deleted callback targets must never be invoked, even after a bad edit.
    for (const node of this.detached) if (!node.parent) this.forget(node);
    this.detached.clear();
    let encoded = t, nativeMs = 0, data: Uint8Array | undefined;
    try {
      for (const parent of this.structural) {
        if (!this.mounted.has(parent.id)) continue;
        for (const child of parent.children) this.create(child, created);
        const ids = parent.children.map(x => x.id);
        packet.splice(parent.id, parent.sentChildren, ids);
        edits.push([parent,ids]);
      }
      for (const node of this.changed) {
        if (this.mounted.has(node.id)) packet.patch(node.id, node.sent, node.props);
      }
      if (packet.commands) {
        data = packet.finish();
        encoded = performance.now();
        this.submit(data);
        nativeMs = performance.now() - encoded;
      }
    } catch (error) {
      this.report(error);
      return;
    }
    for (const node of created) {
      this.mounted.set(node.id, node);
      node.sent = node.props;
    }
    for (const [parent, ids] of edits) parent.sentChildren = ids;
    for (const node of this.changed) node.sent = node.props;
    this.changed.clear();
    this.structural.clear();
    if (data) this.onCommit?.({
      bytes: data.length, properties: packet.properties, commands: packet.commands,
      nodes: this.mounted.size - 1, encodeMs: encoded - t, nativeMs,
    }, data);
  }
}
