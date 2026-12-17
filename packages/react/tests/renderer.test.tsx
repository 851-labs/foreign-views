import { expect, test } from "bun:test";
import { Activity, useState, useEffect, useRef, createContext, useContext, memo } from "react";
import { Button, Text, Slider, ScrollView, VStack, TextField, Toggle, WebView } from "@foreign-views/swiftui/react";
import { MetalView } from "@foreign-views/metal/react";
import { createTestClock, mount } from "@foreign-views/react/testing";
import { fieldID, version, Packet } from "@foreign-views/core";

function Mixer() {
  const [name, setName] = useState("");
  const [volume, setVolume] = useState(0);
  const [muted, setMuted] = useState(false);
  const [track, setTrack] = useState("");
  return <VStack>
    <TextField label="Track" value={name} onChange={setName} onSubmit={() => setTrack(name)} />
    <Button label="Reset" onPress={() => { setName(""); setTrack(""); setVolume(0); setMuted(false); }} />
    <Toggle label="Mute" value={muted} onChange={setMuted} />
    <Slider label="Volume" value={volume} onChange={setVolume} />
    <Text>{track || "Untitled"}</Text>
    <Text>{muted ? "Muted" : Math.round(volume * 100) + "%"}</Text>
  </VStack>;
}

test("native text, buttons, switches and sliders round-trip without a web view", () => {
  const app = mount(<Mixer />);
  try {
    expect(app.nodes("web")).toHaveLength(0);
    const field = app.control("Track");
    app.send(field, "text", "Joël 🌊");
    app.send(field, "submit");
    app.send("Volume", "slider", 0.64);
    expect(app.labels()).toEqual(["Joël 🌊", "64%"]);
    app.send("Mute", "toggle", true);
    expect(app.labels()).toContain("Muted");
    expect(app.control("Track")).toBe(field);
    app.send("Reset", "press");
    expect(app.labels()).toEqual(["Untitled", "0%"]);
    expect(app.control("Track").props.text).toBe("");
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
});

test("context, effect cleanup, refs, memoized children, handler replacement and stale events", () => {
  const log: string[] = [];
  const Context = createContext("A");
  const Child = memo(function Child() {
    const v = useContext(Context);
    const ref = useRef(0);
    useEffect(() => {
      log.push("mount " + v);
      return () => { log.push("clean " + v); };
    }, [v]);
    return <Button label="Trigger" onPress={() => log.push(v + ++ref.current)} />;
  });
  const Demo = ({ value }: { value: string }) => <Context value={value}><Child /></Context>;
  const app = mount(<Demo value="A" />);
  const button = app.control("Trigger");
  app.send(button, "press");
  app.render(<Demo value="B" />);
  expect(app.commits).toHaveLength(1); // handlers stay on the JS side
  app.send(button, "press");
  app.unmount();
  app.send(button, "press");
  expect(log).toEqual(["mount A","A1","clean A","mount B","B2","clean B"]);
  expect(app.tree.mounted.size).toBe(1);
});

test("controlled input rejection sends a correction while accepted native edits need no echo", () => {
  function Form() {
    const [value, setValue] = useState("a");
    return <VStack>
      <TextField label="Letters" value={value} onChange={s => setValue(s.replace(/\d/g, ""))} />
      <Slider label="Locked" value={0.5} onChange={() => {}} />
    </VStack>;
  }
  const app = mount(<Form />);
  app.send("Letters", "text", "abc");
  expect(app.commits).toHaveLength(1);
  app.send("Letters", "text", "abc9");
  expect(app.control("Letters").sent.text).toBe("abc");
  expect(app.commits.at(-1)).toMatchObject({commands:1,properties:1,bytes:22});
  app.send("Locked", "slider", 0.7);
  expect(app.control("Locked").sent.value).toBe(0.5);
  expect(app.commits.at(-1)).toMatchObject({commands:1,properties:1,bytes:23});
  app.unmount();
});

test("a state change sends one changed field with no repeated siblings or static props", () => {
  function Row() {
    const [v, set] = useState("95.6");
    return <VStack><Button label="Advance" onPress={() => set("95.7")} />
      <Text digits size={17}>{v}</Text></VStack>;
  }
  const app = mount(<ScrollView>{Array.from({length:1000},(_,i) => <Text key={i}>{i}</Text>)}<Row /></ScrollView>);
  app.send("Advance", "press");
  expect(app.commits.at(-1)).toMatchObject({nodes:1004, commands:1, properties:1, bytes:23});
  const packet = app.packets[1], view = new DataView(packet.buffer);
  expect(view.getUint32(0,true)).toBe(version);
  expect(packet[8]).toBe(2);
  expect(packet[14]).toBe(fieldID.get("text")!);
  expect(new TextDecoder().decode(packet.subarray(19))).toBe("95.7");
  app.unmount();
});

test("keyed reorder transmits only a splice, deletion forgets descendants and insertion gets a new identity", () => {
  const list = (keys: string[]) => <ScrollView>{keys.map(k => <VStack key={k}><Text>{k}</Text></VStack>)}</ScrollView>;
  const app = mount(list(["a","b","c","d","e"]));
  const parent = app.nodes("scroll")[0];
  const [a,b,c,d,e] = parent.children;
  app.render(list(["a","d","c","b","e"]));
  expect(parent.children.map(n => n.id)).toEqual([a.id,d.id,c.id,b.id,e.id]);
  expect(app.commits.at(-1)).toMatchObject({commands:1,properties:0,bytes:37});
  expect(app.packets[1][8]).toBe(3);
  app.render(list(["d","c","b","e"]));
  expect(app.tree.mounted.has(a.children[0].id)).toBeFalse();
  app.render(list(["d","c","a","e","b"]));
  expect(parent.children[2].id).not.toBe(a.id);
  expect(parent.children[4]).toBe(b);
  expect(app.commits.at(-1)).toMatchObject({commands:3, properties:1});
  app.unmount();
});

test("native surfaces keep their identity and skip unchanged buffers and page source", () => {
  const page = "<p>Hello</p>";
  const demo = (color?: number, payload="one") => <VStack>
    <MetalView shader="source" uniforms={new Float32Array([1,2])} />
    <WebView html={page} interactive payload={payload} color={color} />
  </VStack>;
  const app = mount(demo(0xff00ff));
  const webId = app.nodes("web")[0].id;
  app.render(demo(0xff00ff));
  expect(app.commits).toHaveLength(1);
  app.render(demo());
  expect(app.commits.at(-1)).toMatchObject({commands:1,properties:1,bytes:15});
  expect(app.packets[1][14]).toBe(128 | fieldID.get("color")!);
  app.render(demo(undefined, "two"));
  expect(app.commits.at(-1)).toMatchObject({commands:1,properties:1,bytes:22});
  expect(app.nodes("web")[0].id).toBe(webId);
  app.unmount();
});

test("wire growth, embedded null, emoji and invalid property checks", () => {
  const p = new Packet();
  const text = "🎨\0測試".repeat(3000);
  p.patch(17, {}, {text});
  const data = p.finish();
  expect(new TextDecoder().decode(data.subarray(19))).toBe(text);
  expect(() => p.patch(1, {}, {before: 12})).toThrow("Unknown native prop");
  expect(() => p.patch(1, {}, {value: NaN})).toThrow("Invalid number");
  expect(() => p.patch(1, {}, {uniforms: [1, Infinity]})).toThrow();
});

test("the last edit is committed before Return arrives in the same native event batch", () => {
  const app = mount(<Mixer />);
  try {
    const id = app.control("Track").id;
    app.dispatch([
      {id, event:3, number:0, text:"Ada"},
      {id, event:2, number:0, text:""},
    ]);
    expect(app.labels()).toContain("Ada");
  } finally { app.unmount(); }
});

test("nested dynamic keyed edits maintain child order and release detached subtrees", () => {
  const rows = (ids: number[]) => <VStack>
    {ids.map(id => <VStack key={id}><Text>{id}</Text></VStack>)}
  </VStack>;
  const app = mount(rows([]));
  let seed = 42;
  function random() {
    seed = Math.imul(seed,1664525) + 1013904223 >>> 0;
    return seed / 4294967296;
  }
  const ids = Array.from({length:45},(_,i)=>i);
  for (let t=0; t<60; t++) {
    for (let i=ids.length-1;i>0;i--) {
      const j = Math.floor(random()*(i+1));
      [ids[i],ids[j]] = [ids[j],ids[i]];
    }
    const group = ids.slice(0, Math.floor(random()*ids.length));
    app.render(rows(group));
    const current = app.tree.root.children[0].children;
    expect(current.map(c => c.children[0].props.text)).toEqual(group.map(String));
    expect(app.tree.mounted.size).toBe(group.length*2 + 2);
  }
  app.unmount();
});

test("a rejected commit retries every unsent change against the last accepted structure", () => {
  const app = mount(<VStack><Text>First</Text></VStack>);
  const label = app.nodes("text")[0];
  const good = app.tree.submit;
  let attempt: number[] = [];
  const submit = app.tree as {submit: typeof good};
  submit.submit = bytes => { attempt = [...bytes]; throw Error("test rejection"); };
  const next = () => <VStack><Text>Second</Text><Button label="New" onPress={() => {}} /></VStack>;
  app.render(next());
  expect(app.errors).toHaveLength(1);
  expect(label.sent.text).toBe("First");
  expect(app.nodes("button")).toHaveLength(0);
  submit.submit = good;
  app.render(next());
  expect(app.nodes("button")).toHaveLength(1);
  expect(label.sent.text).toBe("Second");
  expect([...app.packets.at(-1)!]).toEqual(attempt);
  app.unmount();
});

test("invalid numbers can be fixed without replacing the tree or re-sending unrelated fields", () => {
  const app = mount(<Text color={0x3366ff} size={16}>Value</Text>);
  app.render(<Text color={0x3366ff} size={NaN}>Value</Text>);
  expect(app.errors).toHaveLength(1);
  expect(app.commits).toHaveLength(1);
  app.render(<Text color={0x3366ff} size={24}>Value</Text>);
  expect(app.commits.at(-1)).toMatchObject({commands:1, properties:1, nodes:1});
  app.unmount();
});

test("Activity pauses effects and restores the same native text and counter when shown", () => {
  const clock = createTestClock();
  function Counter() {
    const [count, setCount] = useState(0);
    useEffect(() => clock.every(10, () => setCount(n => n + 1)), []);
    return <Text>{count}</Text>;
  }
  const view = (mode: "visible" | "hidden") => <Activity mode={mode}><Counter /></Activity>;
  const app = mount(view("visible"));
  try {
    const [label] = app.nodes("text");
    clock.advanceBy(20);
    expect(label.sent.text).toBe("2");
    app.render(view("hidden"));
    expect(label.sent.hidden).toBeTrue();
    expect(clock.pending).toBe(0);
    clock.advanceBy(100);
    app.render(view("visible"));
    expect(app.nodes("text")[0]).toBe(label);
    expect(label.sent.hidden).toBeUndefined();
    expect(label.sent.text).toBe("2");
    clock.advanceBy(10);
    expect(label.sent.text).toBe("3");
    expect(app.errors).toEqual([]);
  } finally { app.unmount(); }
  expect(clock.pending).toBe(0);
});
