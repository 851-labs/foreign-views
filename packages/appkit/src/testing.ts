import { createViewRoot, type View } from "@foreign-views/core";
import { mountTestView } from "@foreign-views/core/testing";

export function mount(view: View) {
  return mountTestView(createViewRoot, view);
}
