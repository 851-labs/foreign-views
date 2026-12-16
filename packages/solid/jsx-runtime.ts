import type { JSX as Solid } from "solid-js";
import type { Instance } from "@foreign-views/core";

// Solid's JSX.Element references the DOM Node type. In a Bun-only project
// without lib.dom that resolves to any, so keep native children typed here.
type NativeChild = Instance | string | number | boolean | null | undefined | readonly NativeChild[];

// TypeScript uses this namespace with @jsxImportSource @foreign-views/solid.
// Babel's universal transform emits createComponent calls for native tags.
export namespace JSX {
  export type Element = unknown extends Solid.Element ? NativeChild : Solid.Element;
  export interface ElementChildrenAttribute { children: {} }
  export interface IntrinsicElements {}
}
