import { createTestClock as clock, mountTestView } from "@foreign-views/core/testing";
import type { ReactNode } from "react";
import { createRoot, flushTestWork } from "./reconciler";

export const createTestClock = () => clock(flushTestWork);

export function mount(element: ReactNode) {
  return mountTestView(createRoot, element);
}
