import { writeSync } from "node:fs";
import { launch, NSWindow } from "@foreign-views/appkit";
import { counter, requiredViews } from "./panel";

launch(() => {
  const window = new NSWindow({
    title: "Panel comparison", width: 320, height: 180,
    host: "swiftui", appearance: "light", requires: requiredViews,
  });
  window.contentView = counter(result => {
    writeSync(1, result + "\n");
    queueMicrotask(() => window.close());
  });
  return window;
});
