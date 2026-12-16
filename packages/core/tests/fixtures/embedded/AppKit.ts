import { NSButton, button } from "@foreign-views/appkit";
import { embed } from "@foreign-views/appkit/embedded";
import { ready, type State, type Message } from "./shared";

embed<State, Message>((initial, send) => {
  let count = 0, input = initial;
  const view = new NSButton({ title: input.title + " 0", onPress() {
    view.set({ title: input.title + " " + ++count });
    send({ title: input.title, count });
  } });
  return {
    view,
    update(next) { input = next; view.set({ title: next.title + " " + count }); },
    dispose: ready(send),
  };
}, { requires: [button] });
