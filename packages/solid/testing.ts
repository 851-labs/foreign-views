import { mountTestView } from "@foreign-views/core/testing";
import { createRoot, type View } from "./src/renderer";
export { createTestClock } from "@foreign-views/core/testing";

export function mount(view: View) {
  return mountTestView(createRoot, view);
}
