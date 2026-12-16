import { useEffect, useState } from "react";
import { button } from "@foreign-views/appkit";
import { nativeComponent } from "@foreign-views/react";
import { embed } from "@foreign-views/react/embedded";
import { ready, type State, type Message } from "./shared";
const Increment = nativeComponent(button);

embed<State, Message>(({input, send}) => {
  const [count, set] = useState(0);
  useEffect(() => ready(send), [send]);
  return <Increment title={input.title + " " + count} onPress={() => {
    set(count + 1);
    send({ title: input.title, count: count + 1 });
  }}/>;
}, { requires: [button] });
