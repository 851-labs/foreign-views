import { embed } from "@foreign-views/appkit/embedded";
import { counter, requiredViews } from "./panel";

embed<number, string>((_, send) => ({
  view: counter(send),
  update() {},
}), { requires: requiredViews });
