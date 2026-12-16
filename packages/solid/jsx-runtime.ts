import type { JSX as Solid } from "solid-js";

// TypeScript uses this namespace with @jsxImportSource @glasswave/solid.
// Babel's universal transform emits createComponent calls for native tags.
export namespace JSX {
  export type Element = Solid.Element;
  export interface ElementChildrenAttribute { children: {} }
  export interface IntrinsicElements {}
}
