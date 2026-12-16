import type { NativeDefinition, NativeProps } from "./modules";
import type { RendererRoot } from "./runtime";
import type { Kind, Props } from "./schema";
import { HostTree, Instance, batchBindings, type Submit } from "./tree";

export const batch = batchBindings;

/** A typed owner of a single node. Handles are allocated on attachment. An
 * already detached view can be attached again, always with a fresh handle. */
export class View<P extends object = object> {
  private node?: Instance;
  private parent?: View;
  private items: View[] = [];
  private input: P;

  constructor(readonly kind: Kind, props: P, children: readonly View[] = [],
              private readonly definition?: NativeDefinition) {
    this.input = { ...props };
    this.setChildren(children);
  }

  get handle() { return this.node?.id; }
  get props(): Readonly<P> { return this.input; }
  get children(): readonly View[] { return this.items; }

  private arguments(props: object) {
    return this.definition ? { ...props, definition: this.definition } : props as Props;
  }

  set(patch: Partial<P>) {
    const next = { ...this.input, ...patch };
    this.node?.update(this.arguments(next));
    this.input = next;
    this.node?.tree.invalidate();
    return this;
  }

  setChildren(children: readonly View[]) {
    if (this.definition && !this.definition.children && children.length)
      throw Error(this.definition.name + " cannot have children");
    const keep = new Set(children);
    if (keep.size !== children.length) throw Error("A native child cannot appear twice");
    for (const child of children) {
      for (let ancestor: View | undefined = this; ancestor; ancestor = ancestor.parent) {
        if (ancestor === child) throw Error("A view cannot contain an ancestor");
      }
      if (child.parent !== this && (child.parent || child.node)) throw Error("Detach the view from its current parent first");
    }
    if (children.length === this.items.length && children.every((child, i) => child === this.items[i])) return this;

    // Prepare new subtrees first. A throwing prop check must not detach live children.
    const attached: View[] = [];
    try {
      if (this.node) for (const child of children) {
        if (!child.node) {
          child.attach(this.node.tree);
          attached.push(child);
        }
      }
    } catch (error) {
      for (const child of attached) child.release();
      throw error;
    }
    for (const old of this.items) if (!keep.has(old)) {
      if (this.node) this.node.remove(old.node!);
      old.parent = undefined;
      old.release();
    }
    this.items = [...children];
    for (const child of children) {
      child.parent = this;
      if (this.node) this.node.add(child.node!);
    }
    this.node?.tree.invalidate();
    return this;
  }

  /** A binary-backed view may need to materialize a full snapshot on reattachment. */
  protected prepareMount() {}
  /** The last payload the native host accepted. Undefined until the first commit. */
  protected get submittedData() { return this.node?.sent.nativeData as Uint8Array | undefined; }

  private attach(tree: HostTree) {
    if (this.node) throw Error("View already mounted");
    this.prepareMount();
    const node = new Instance(tree, this.kind, this.arguments(this.input));
    this.node = node;
    try {
      for (const child of this.items) node.add(child.attach(tree), undefined, true);
    } catch (error) {
      this.release();
      throw error;
    }
    return node;
  }

  private release() {
    this.node = undefined;
    for (const child of this.items) child.release();
  }

  static createRoot(submit: Submit, report: (error: unknown) => void = console.error): RendererRoot<View> {
    const tree = new HostTree(submit, report);
    let current: View | undefined;
    function mount(next?: View) {
      if (current === next) return tree.flush();
      if (next?.parent) throw Error("A child cannot also be a window root");
      if (next) {
        const node = next.attach(tree);
        try { tree.installRoot(node); }
        finally {
          if (tree.mounted.has(node.id)) {
            current?.release();
            current = next;
          } else next.release();
        }
      } else if (current) {
        tree.root.remove(current.node!);
        current.release();
        current = undefined;
        tree.flush();
      }
    }
    return {
      tree, render: mount, unmount: () => mount(),
      dispatch(events) {
        batch(() => {
          for (const event of events) {
            const node = tree.mounted.get(event.id);
            if (!node?.parent) continue;
            // Earlier events in this batch can already have detached a whole
            // subtree. Its instances stay in mounted until the commit.
            let parent = node.parent;
            while (parent.parent) parent = parent.parent;
            if (parent === tree.root) node.dispatch(event);
          }
        });
        if (tree.changed.size) tree.flush();
      },
    };
  }
}

export class ModuleView<D extends NativeDefinition> extends View<NativeProps<D>> {
  constructor(definition: D, props: NativeProps<D>, children: readonly View[] = []) {
    super("native", props, children, definition);
  }
}

export const createViewRoot = View.createRoot;
