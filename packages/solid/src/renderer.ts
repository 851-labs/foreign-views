import * as kindsByName from "@foreign-views/core/tags";
import {
  EventID, HostTree, Instance, type Input, type Submit,
} from "@foreign-views/core";
import {
  batch, catchError, children, createComponent, createContext, createEffect,
  createRenderEffect, createRoot as solidRoot, createSignal, untrack,
} from "./client";
import type { JSX } from "./jsx-runtime";

export interface Host {
  tree: HostTree;
  invalidate: () => void;
}
export const Native = createContext<Host>();

// Solid owns component lifetimes and lists. Here we only reconcile the
// resulting flat native children of a parent, using instance identity.
const inlineText = new WeakSet<Instance>();
function reconcile(host: Host, parent: Instance, values: readonly unknown[]) {
  const prev = parent.children;
  const next: Instance[] = [];
  for (const value of values) {
    if (value == null || typeof value === "boolean") continue;
    if (typeof value === "number" || typeof value === "string") {
      const text = String(value);
      let node = prev[next.length];
      if (!inlineText.has(node)) {
        node = new Instance(host.tree, kindsByName.Text, { text });
        inlineText.add(node);
      } else if (node.props.text !== text) {
        node.update({ text });
        host.invalidate();
      }
      next.push(node);
    } else {
      if (!(value instanceof Instance) || value.tree !== host.tree)
        throw TypeError("Expected a native Foreign Views component, text or a number");
      if (value.parent && value.parent !== parent)
        throw Error("A native child cannot have two parents");
      next.push(value);
    }
  }

  let start = 0, a = prev.length, b = next.length;
  while (start < a && start < b && prev[start] === next[start]) start++;
  while (a > start && b > start && prev[a - 1] === next[b - 1]) { a--; b--; }
  if (start === a && start === b) return;
  const keep = new Set(next);
  if (keep.size !== next.length) throw Error("A native child cannot appear twice");
  for (let i = start; i < a; i++) if (!keep.has(prev[i])) parent.remove(prev[i]);
  const initial = !host.tree.mounted.has(parent.id);
  for (let i = b - 1; i >= start; i--) parent.add(next[i], next[i + 1], initial);
  // An unmounted parent may be waiting for a rejected initial packet to
  // retry. A nested structural edit alone must wake that transaction too.
  host.invalidate();
}

export function bindChildren(host: Host, parent: Instance, read: () => JSX.Element) {
  // Resolve nested accessors (For, Show, fragments) independently of props.
  // Changing spacing, for example, must never evaluate the children again.
  const content = children(read);
  createRenderEffect(() => reconcile(host, parent, content.toArray()));
}

export type View = () => JSX.Element;

export function createRoot(submit: Submit, onError: (error: unknown) => void = console.error) {
  const tree = new HostTree(submit, onError);
  let dispose: (() => void) | undefined;
  let depth = 0;
  function transaction(fn: () => void) {
    depth++;
    try { fn(); }
    catch (error) { onError(error); }
    finally { if (!--depth) tree.flush(); }
  }

  function render(factory: View) {
    transaction(() => {
      // Build a replacement under its own owner before touching the live
      // root. A thrown component or failed mount leaves the old UI usable.
      let failed = false;
      let release: (() => void) | undefined;
      let attach: (() => void) | undefined;
      try {
        solidRoot(clean => {
          release = clean;
          const [revision, request] = createSignal(undefined, { equals: false });
          // Render effects run before user effects, so a signal update (or a
          // Solid batch) affecting many nodes produces a single native packet.
          let queued = false;
          const host = {
            tree,
            invalidate() {
              if (depth || queued) return;
              queued = true;
              request();
            },
          };
          createEffect(() => {
            revision();
            queued = false;
            if (!depth) untrack(() => tree.flush());
          });
          catchError(() => {
            const output = createComponent(Native.Provider, {
              value: host,
              get children() { return factory(); },
            });
            const content = children(() => output);
            const [live, activate] = createSignal(false);
            createRenderEffect(() => {
              if (live()) reconcile(host, tree.root, content.toArray());
            });
            attach = () => activate(true);
          }, error => { failed = true; onError(error); });
        });
        if (!failed) attach?.();
        if (failed || !attach) return;
        const old = dispose;
        dispose = release;
        release = undefined;
        old?.();
      } finally { release?.(); }
    });
  }

  function dispatch(events: Input[]) {
    // A submit or button action can arrive in the same AppKit pump as the
    // last edit. Publish the new handlers and field values before running it.
    let start = 0;
    while (start < events.length) {
      let end = start + 1;
      while (end < events.length && events[end].event !== EventID.submit &&
             events[end].event !== EventID.press && events[end].event !== EventID.menuCommand && events[end].event !== EventID.native) end++;
      transaction(() => batch(() => {
        for (let i = start; i < end; i++) tree.mounted.get(events[i].id)?.dispatch(events[i]);
      }));
      start = end;
    }
  }

  function unmount() {
    transaction(() => {
      const clean = dispose;
      dispose = undefined;
      try { clean?.(); }
      finally { for (const node of tree.root.children) tree.root.remove(node); }
    });
  }
  return { tree, render, dispatch, unmount };
}
