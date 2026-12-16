import * as kindsByName from "@foreign-views/core/tags";
import { createContext, type ReactNode } from "react";
import Reconciler from "react-reconciler";
import { ConcurrentRoot, DefaultEventPriority, NoEventPriority } from "react-reconciler/constants";
import { EventID, type Kind, type Props } from "@foreign-views/core";
import { HostTree, Instance, type Input, type Submit } from "@foreign-views/core";

const noop = () => {};
const no = () => false;
const none = () => null;
const context = {};
let priority = NoEventPriority;
const show = (node: Instance, hidden: boolean) => {
  node.hidden = hidden;
  node.update(node.input);
};

const renderer = Reconciler({
  rendererVersion: "0.2.0",
  rendererPackageName: "@foreign-views/react",
  isPrimaryRenderer: true,
  supportsMutation: true,
  supportsPersistence: false,
  supportsHydration: false,
  supportsMicrotasks: true,
  getRootHostContext: () => context,
  getChildHostContext: () => context,
  getPublicInstance: (node: Instance) => node,
  prepareForCommit: none,
  resetAfterCommit: (tree: HostTree) => tree.flush(),
  createInstance: (type: Kind, props: Props, tree: HostTree) => new Instance(tree, type, props),
  createTextInstance: (text: string, tree: HostTree) => new Instance(tree, kindsByName.Text, { text }),
  shouldSetTextContent: (type: Kind) => type === "text" || type === "button",
  finalizeInitialChildren: no,
  appendInitialChild: (node: Instance, child: Instance) => node.add(child, undefined, true),
  appendChild: (node: Instance, child: Instance) => node.add(child),
  appendChildToContainer: (tree: HostTree, node: Instance) => tree.root.add(node),
  insertBefore: (node: Instance, child: Instance, before: Instance) => node.add(child, before),
  insertInContainerBefore: (tree: HostTree, node: Instance, before: Instance) => tree.root.add(node, before),
  removeChild: (node: Instance, child: Instance) => node.remove(child),
  removeChildFromContainer: (tree: HostTree, node: Instance) => tree.root.remove(node),
  clearContainer(tree: HostTree) {
    for (const child of [...tree.root.children]) tree.root.remove(child);
    return false;
  },
  commitUpdate: (node: Instance, _type: Kind, _old: Props, next: Props) => node.update(next),
  commitTextUpdate: (node: Instance, _old: string, text: string) => node.update({ text }),
  hideInstance: (node: Instance) => show(node, true),
  unhideInstance: (node: Instance) => show(node, false),
  hideTextInstance: (node: Instance) => show(node, true),
  unhideTextInstance: (node: Instance) => show(node, false),
  detachDeletedInstance: noop, resetTextContent: noop, commitMount: noop,
  scheduleTimeout: setTimeout, cancelTimeout: clearTimeout, noTimeout: -1,
  scheduleMicrotask: queueMicrotask, getInstanceFromNode: none, preparePortalMount: noop,
  setCurrentUpdatePriority: (next: number) => { priority = next; },
  getCurrentUpdatePriority: () => priority,
  resolveUpdatePriority: () => priority || DefaultEventPriority,
  shouldAttemptEagerTransition: no, trackSchedulerEvent: noop, resolveEventType: none,
  resolveEventTimeStamp: () => -1.1,
  maySuspendCommit: no, maySuspendCommitOnUpdate: no, maySuspendCommitInSyncRender: no,
  preloadInstance: () => true, startSuspendingCommit: noop, suspendInstance: noop,
  suspendOnActiveViewTransition: noop, waitForCommitToBeReady: none,
  getSuspendedCommitReason: none, NotPendingTransition: null,
  HostTransitionContext: createContext(null), resetFormInstance: noop,
  bindToConsole: (method: "error" | "warn", args: unknown[]) => console[method].bind(console, ...args),
});

// The test adapter uses the same synchronous priority as a discrete input.
export function flushTestWork(run: () => void) {
  renderer.flushSyncFromReconciler(run);
  renderer.flushPassiveEffects();
}

let injected = false;
export function createRoot(submit: Submit, onError: (e: unknown) => void = console.error) {
  if (!injected) {
    renderer.injectIntoDevTools();
    injected = true;
  }
  const tree = new HostTree(submit, onError);
  const fiber = renderer.createContainer(tree, ConcurrentRoot, null, false, null, "fv-",
    onError, onError, console.warn, null);

  function render(node: ReactNode) {
    renderer.updateContainerSync(node, fiber, null, null);
    renderer.flushSyncWork();
    renderer.flushPassiveEffects();
  }
  function dispatch(events: Input[]) {
    // Flush before a discrete action. Return may arrive in the same AppKit
    // pump as the last keystroke, and its callback needs the new field value.
    let start = 0;
    while (start < events.length) {
      let end = start + 1;
      while (end < events.length && events[end].event !== EventID.submit &&
             events[end].event !== EventID.press && events[end].event !== EventID.menuCommand && events[end].event !== EventID.native) end++;
      renderer.flushSyncFromReconciler(() => {
        for (let i = start; i < end; i++) tree.mounted.get(events[i].id)?.dispatch(events[i]);
      });
      if (tree.changed.size) tree.flush(); // controlled input rejected an edit
      start = end;
    }
  }
  return { tree, render, dispatch, unmount: () => render(null) };
}
