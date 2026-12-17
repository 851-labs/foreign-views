/** @jsxImportSource @foreign-views/solid */
import {
  createContext, createEffect, createSignal, For, onCleanup, Show, useContext, type Accessor,
} from "solid-js";
import { createStore } from "solid-js/store";
import type { Instance } from "@foreign-views/core";
import { Button, List, ScrollView, Text, VStack } from "@foreign-views/swiftui/solid";

const Prefix = createContext("unprovided");

export function scene() {
  const [count, setCount] = createSignal(0);
  const [items, setItems] = createSignal(["a", "b", "c", "d", "e"]);
  const [style, setStyle] = createStore({ visible: true, color: 0x223344 });
  const log: string[] = [];
  let title: Instance | undefined;
  function Item(props: { name: string }) {
    const prefix = useContext(Prefix);
    const name = props.name;
    log.push("mount " + name);
    onCleanup(() => log.push("clean " + name));
    return <VStack><Text>{prefix}{name}</Text></VStack>;
  }
  function App() {
    log.push("App");
    createEffect(() => { log.push("effect " + count()); });
    onCleanup(() => log.push("disposed"));
    return <Prefix.Provider value="row ">
      <VStack spacing={count()}>
        <Text ref={node => title = node} color={style.color}>Count {count()}</Text>
        <Show when={style.visible}>
          <Button onPress={() => setCount(n => n + 1)}>Add {count()}</Button>
        </Show>
        <ScrollView>
          <For each={items()}>{name => <Item name={name} />}</For>
        </ScrollView>
      </VStack>
    </Prefix.Provider>;
  }
  return { App, log, setCount, setItems, setStyle, title: () => title };
}

interface Row { id: number; name: string }

export function catalog() {
  const [items, setItems] = createSignal(Array.from({ length: 200 }, (_, id) => ({ id, name: "R" + id })));
  const [windowed, setWindowed] = createSignal(true);
  const disposed = new Set<number>();

  function Entry(props: { item: Accessor<Row>; index: Accessor<number> }) {
    const id = props.item().id;
    onCleanup(() => { disposed.add(id); });
    return <Text>{props.index()} {props.item().name}</Text>;
  }
  function App() {
    return <List data={items()} keyOf={row => row.id} rowHeight={24} fill windowed={windowed()}>
      {(item, index) => <Entry item={item} index={index} />}
    </List>;
  }
  return { App, disposed, setItems, setWindowed };
}

export function fragments() {
  const [show, setShow] = createSignal(false);
  const [text, setText] = createSignal("inline");
  const [props, setProps] = createSignal<{ children?: string; spacing?: number }>({});
  function App() {
    return <>
      <VStack>
        <Text>first</Text>
        {show() && <><Text>left</Text><Text>right</Text></>}
        {text()}
        <Text>last</Text>
      </VStack>
      <VStack {...props()} />
    </>;
  }
  return { App, setShow, setText, setProps };
}
