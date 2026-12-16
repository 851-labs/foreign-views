import { mountTestView } from "@foreign-views/core/testing";
import type { ReactNode } from "react";
import { createRoot } from "./reconciler";

export function mount(element: ReactNode) {
  return mountTestView(createRoot, element);
}
