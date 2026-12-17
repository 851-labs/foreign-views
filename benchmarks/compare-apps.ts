import { createElement } from "react";
import { EventID, type HostTree, type Input, type Submit } from "@foreign-views/core";
import { createRoot as reactRoot } from "@foreign-views/react";
import { createComponent, createRoot as solidRoot } from "@foreign-views/solid";
import { compileSolid } from "@foreign-views/solid/compiler";
import Pulse, { windowOptions } from "../apps/pulse/src/App";
import type { PulseProps } from "../apps/pulse/src/model";

function fail(error: unknown): never { throw error; }

export interface App {
  tree: HostTree;
  mount(): void;
  dispatch(events: Input[]): void;
  unmount(): void;
}

// Use the two shipped components. Solid JSX needs its universal transform,
// whereas Bun can load the React TSX entry directly.
export async function pulseApps(react: typeof Pulse = Pulse, solid = import.meta.dir + "/../apps/pulse-solid/src/App.tsx") {
  const { app } = await compileSolid(solid);
  return [
    {
      name: "React", options: windowOptions,
      create(submit: Submit, props: PulseProps = {}): App {
        const root = reactRoot(submit, fail);
        return { ...root, mount: () => root.render(createElement<PulseProps>(react, props)) };
      },
    },
    {
      name: "Solid", options: app.windowOptions,
      create(submit: Submit, props: PulseProps = {}): App {
        const root = solidRoot(submit, fail);
        return { ...root, mount: () => root.render(() => createComponent(app.default, props)) };
      },
    },
  ];
}

export function control(tree: HostTree, label: string) {
  for (const node of tree.mounted.values()) if (node.props.label === label) return node;
  throw Error("Missing Pulse control " + label);
}

export function input(tree: HostTree, label: string, tempo?: number): Input {
  const node = control(tree, label);
  if (node.kind !== (tempo === undefined ? "action" : "slider")) throw Error("Unexpected control " + label);
  return { id: node.id, event: tempo === undefined ? EventID.press : EventID.slider, number: tempo ?? 0, text: "" };
}

export { snapshot } from "@foreign-views/core/testing";
