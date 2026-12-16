import { mkdir, writeFile } from "node:fs/promises";
import { $ } from "bun";
import { useState } from "react";
import { HStack, Text, Toggle, VStack } from "glasswave";
import { createRoot } from "../sdk/reconciler";
import { EventID } from "../sdk/schema";
import { measureRelay } from "./relay";

const sizes = [1,100,1000,5000,10000];
const dir = ".build/bench/";
await mkdir(dir, { recursive:true });
const swift = ["Model", "Packet", "Schema.generated"].map(n => "native/Sources/GlassNative/"+n+".swift");
await $`xcrun swiftc -O -swift-version 6 ${swift} benchmarks/main.swift -o .build/bench/read`;

function Row({i}: {i: number}) {
  const [flipped, setFlipped] = useState(false);
  const start = i%2===0;
  return <HStack spacing={10}>
    <Text size={13}>Relay {i}</Text>
    <Text digits>{flipped ? "95.7" : "95.6"}</Text>
    <Toggle label="Track" value={start !== flipped} onChange={v => setFlipped(v !== start)} />
  </HStack>;
}
function measure(count: number, body: (i: number) => void) {
  const runs = [];
  for (let i=0; i<count+10; i++) {
    const t = performance.now();
    body(i);
    const elapsed = performance.now()-t;
    if (i >= 10) runs.push(elapsed);
  }
  runs.sort((a,b) => a-b);
  return {median:runs[Math.floor(count/2)],p95:runs[Math.floor(count*.95)]};
}
async function workload(n: number) {
  // Reproduce the previous tree (positional string IDs, no JS handlers).
  const rows = Array.from({length:n},(_,i) => ({id:"0."+i, kind:"hstack",props:{spacing:10},children:[
    {id:"0."+i+".0",kind:"text",props:{text:"Relay "+i,size:13},children:[]},
    {id:"0."+i+".1",kind:"text",props:{text:"95.6",digits:true},children:[]},
    {id:"0."+i+".2",kind:"toggle",props:{label:"Track",checked:i%2===0},children:[]}
  ]}));
  const snapshot = {id:"0",kind:"vstack",props:{spacing:5},children:rows};
  let jsonBytes = 0;
  const json = measure(61,i => {
    rows[n-1].children[1].props.text = i%2 ? "95.6" : "95.7";
    jsonBytes = Buffer.from(JSON.stringify(snapshot)+"\0").length;
  });
  await writeFile(dir+n+".json", JSON.stringify(snapshot));
  const packets: Uint8Array[] = [];
  const root = createRoot(bytes => { if (packets.length < 3) packets.push(bytes.slice()); });
  const start = performance.now();
  root.render(<VStack spacing={5}>{rows.map((_,i) => <Row i={i} key={i} />)}</VStack>);
  const renderMountMs = performance.now()-start;
  const last = root.tree.root.children[0].children.at(-1)!.children[2];
  const checked = last.props.checked;
  const patch = measure(101,i => root.dispatch([{
    event:EventID.toggle, id:last.id, number:Number(i%2 ? checked : !checked), text:"",
  }]));
  root.unmount();
  const [create, first, second] = packets;
  if (first.length !== 23 || second.length !== 23) throw Error("Expected one four-byte string patch");
  await Promise.all(["bin","a","b"].map((ext,i) => writeFile(dir+n+"."+ext,packets[i])));
  return { rows:n, jsonBytes, jsonEncodeMs:json.median, mountBytes:create.length, renderMountMs,
    patchBytes:first.length, reactPatchMs:patch.median, reactP95Ms:patch.p95 };
}
const js = [];
for (const n of sizes) js.push(await workload(n));
const native = await $`.build/bench/read ${sizes.map(String)}`.json();
const results = js.map((row,i) => ({...row,...native[i]}));
const relay = measureRelay();
await Bun.write(dir+"results.json", JSON.stringify({results, relay},null,2)+"\n");
console.log("Single text update, milliseconds. React includes dispatch and encoding. Swift includes native model mutation.");
console.table(results.map(row => Object.fromEntries(Object.entries(row).map(([k,v]) => [k,+Number(v).toFixed(5)]))));
console.log("Relay, headless React. Times exclude SwiftUI layout and graphics.");
console.table(relay);
