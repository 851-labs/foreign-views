import { column, NSButton, NSSearchField, NSWindow } from "@foreign-views/appkit";

export function openWindow() {
  const win = new NSWindow({ title: "Event loop test", width: 320, height: 180 });
  let count = 0;
  const button = new NSButton({ title: "Count 0", onPress: () => {
    button.set({ title: "Count " + ++count });
  } });
  win.contentView = column([new NSSearchField({ value: "window" }), button], { spacing: 12, padding: 24 });
  return win;
}
