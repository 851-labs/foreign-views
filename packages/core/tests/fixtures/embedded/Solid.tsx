/** @jsxImportSource @foreign-views/solid */
import { createSignal, onCleanup } from "solid-js";
import { button } from "@foreign-views/appkit";
import { nativeComponent } from "@foreign-views/solid";
import { embed } from "@foreign-views/solid/embedded";
import { ready, type State, type Message } from "./shared";
const Increment = nativeComponent(button);

embed<State, Message>(props => {
  const [count, set] = createSignal(0);
  onCleanup(ready(props.send));
  return <Increment title={props.input.title + " " + count()} onPress={() => {
    const next = set(n => n + 1);
    props.send({ title: props.input.title, count: next });
  }}/>;
}, { requires: [button] });
