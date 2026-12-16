// The pinned reconciler ships no TypeScript declarations. Limit the surface
// used by this renderer and keep host-config behavior covered by real commits.
declare module "react-reconciler" {
  type Root = object;
  type Reporter = (err: unknown, info?: unknown) => void;
  interface Renderer {
    createContainer(host: object, tag: number, hydration: null, strict: boolean, mode: null, prefix: string,
      uncaught: Reporter, caught: Reporter, recoverable: Reporter, indicator: null): Root;
    updateContainerSync(element: import("react").ReactNode, root: Root, parent: null, done: null): void;
    flushSyncWork(): void;
    flushSyncFromReconciler(fn: () => void): void;
    flushPassiveEffects(): boolean;
    injectIntoDevTools(): boolean;
  }
  export default function reconciler(config: object): Renderer;
}
declare module "react-reconciler/constants" {
  export const ConcurrentRoot: number, DefaultEventPriority: number, NoEventPriority: number;
}
declare module "react-refresh/runtime" {
  export function injectIntoGlobalHook(target: typeof globalThis): void;
  export function register(type: unknown, id: string): void;
  export function createSignatureFunctionForTransform(): (...args: unknown[]) => unknown;
  export function performReactRefresh(): unknown;
}
declare module "react-refresh/babel" { const plugin: unknown; export default plugin; }
declare module "@babel/core" {
  export function transformSync(source: string, options: object): { code?: string } | null;
}
declare module "*.metal" { const source: string; export default source }
