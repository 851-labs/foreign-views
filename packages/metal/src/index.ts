import * as kindsByName from "@foreign-views/core/tags";
import { View, type MetalProps } from "@foreign-views/core";

export type { MetalProps } from "@foreign-views/core";

/** MTKView for an AppKit parent or a SwiftUI surface in a hosted subtree.
 * Clock, pointer tracking and optional orbit controls stay on the Mac. */
export class MetalView extends View<MetalProps> {
  constructor(options: MetalProps) { super(kindsByName.MetalView, options); }
  pause() { return this.set({ paused: true }); }
  play() { return this.set({ paused: false }); }
  reset() { return this.set({ reset: (this.props.reset ?? 0) + 1 }); }
  center() { return this.set({ interactionReset: (this.props.interactionReset ?? 0) + 1 }); }
  savePNG() { return this.set({ capture: (this.props.capture ?? 0) + 1 }); }
}
