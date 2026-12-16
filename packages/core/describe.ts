import { components, style } from "./component-data.generated";
import { kindsByName } from "./components";
import { schema, EventID } from "./schema";

export type ComponentName = keyof typeof kindsByName;
export const componentNames = Object.keys(kindsByName) as ComponentName[];
type Field = keyof typeof schema;
type Event = keyof typeof EventID;
export type Property = { type: string; required: boolean; doc?: string; choices?: string[] };
export type Description = {
  name: ComponentName;
  kind: typeof kindsByName[ComponentName];
  props: Record<string, Property & { shared: boolean; wire: { field: Field; encoding: string }[] }>;
  handlers: Record<string, Property & { events: Event[]; wire: { field: Field; encoding: string }[] }>;
  example: string;
  notes: string[];
};

// The cases where a public prop does not have a one-to-one wire field.
// The packet encoder handles validation and conversion in tree.ts.
const converted: Partial<Record<ComponentName, Record<string, Field[]>>> = {
  Button: { children: ["label"] },
  Text: { children: ["text"], bind: ["text", "color", "opacity"] },
  Toggle: { value: ["checked"] },
  TextField: { value: ["text"] },
  MeshGradient: { points: ["coordinates"] },
  MetalView: { texture: ["texWidth", "texHeight", "pixels"], onDrag: ["wantsDrag"],
    onDragEnd: ["wantsDragEnd"], onStats: ["indicator"] },
};

function fields(name: ComponentName, key: string): Field[] {
  if (key === "bindProps") return name === "Button" || name === "Action"
    ? ["disabled", "opacity", "selected"] : ["disabled", "opacity"];
  const special = converted[name]?.[key];
  if (special) return special;
  if (key === "children" || key.startsWith("on")) return [];
  if (Object.hasOwn(schema, key)) return [key as Field];
  throw Error("Missing wire description for " + name + "." + key);
}

function events(name: ComponentName, key: string): Event[] {
  if (key === "onChange") return [name === "TextField" ? "text" : name === "Toggle" ? "toggle" : "slider"];
  if (key === "onDrag") return ["dragStart", "drag"];
  const event = key[2].toLowerCase() + key.slice(3);
  if (!Object.hasOwn(EventID, event)) throw Error("Missing event description for " + name + "." + key);
  return [event as Event];
}

const examples: Record<ComponentName, string> = {
  VStack: '<VStack spacing={8}><Text>Overview</Text><Text>Today</Text></VStack>',
  HStack: '<HStack spacing={8}><Symbol icon="star"/><Text>Favorites</Text></HStack>',
  ZStack: '<ZStack><Symbol icon="circle" symbolSize={42}/><Text>1</Text></ZStack>',
  FixedRows: '<FixedRows itemCount={1} rowHeight={36} onRange={range => console.log(range)}><Text>First</Text></FixedRows>',
  ScrollView: '<ScrollView spacing={8}><Text>One</Text><Text>Two</Text></ScrollView>',
  Action: '<Action label="Save" onPress={() => console.log("Saved")}><Symbol icon="checkmark"/></Action>',
  Spacer: '<HStack><Text>Today</Text><Spacer/><Text>12</Text></HStack>',
  Divider: '<VStack><Text>Before</Text><Divider/><Text>After</Text></VStack>',
  Text: '<Text size={20} weight="semibold">Hello, Mac</Text>',
  Symbol: '<Symbol icon="paperplane.fill" symbolSize={24} color={0x0a84ff}/>',
  Image: '<Image width={32} height={32} source="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="/>',
  Button: '<Button label="Save" icon="checkmark" onPress={() => console.log("Saved")} />',
  Menu: '<Menu label="File"><Button label="New" onPress={() => console.log("New")}/></Menu>',
  TextField: '<TextField label="Name" value="Sam" onChange={name => console.log(name)}/>',
  Toggle: '<Toggle label="Live" value={true} onChange={live => console.log(live)}/>',
  Slider: '<Slider label="Volume" value={0.5} onChange={volume => console.log(volume)}/>',
  MeshGradient: '<MeshGradient columns={2} points={[[0,0],[1,0],[0,1],[1,1]]} colors={[0xf54963,0x437dff,0x8f77ff,0xffb64c]}/>',
  LinearGradient: '<LinearGradient colors={[0x437dff,0x8f77ff]} vertical/>',
  MetalView: '<MetalView width={300} height={160} shader={"fragment float4 fvFragment(FVVertex v [[stage_in]], constant FVFrame &f [[buffer(0)]]) { return float4(v.uv, 0.8, 1.0); }"}/>',
  WebView: '<WebView height={80} html={"<h1>Hello</h1>"}/>',
};

const notes: Partial<Record<ComponentName, string[]>> = {
  Text: ["Provide either children or bind. A binding can also supply color and opacity."],
  Button: ["If label is omitted, text children supply the label."],
  TextField: ["Controlled value. Update it from onChange to accept edits."],
  Toggle: ["Controlled value. Update it from onChange to accept changes."],
  Slider: ["Controlled value between min and max, which default to 0 and 1. Update it from onChange."],
  MeshGradient: ["Each Wave is a number or an object with base, amplitude, frequency and optional phase."],
  WebView: ["Use trusted inline HTML. Scripts require interactive."],
};

export function describeComponent(name: ComponentName): Description {
  if (!Object.hasOwn(components, name)) throw Error("Unknown component " + name);
  const props: Description["props"] = {}, handlers: Description["handlers"] = {};
  for (const [key, data] of Object.entries({ ...style, ...components[name] })) {
    const wire = fields(name, key).map(field => ({ field, encoding: schema[field] }));
    if (key.startsWith("on")) handlers[key] = { ...data, events: events(name, key), wire };
    else props[key] = { ...data, shared: Object.hasOwn(style, key), wire };
  }
  return { name, kind: kindsByName[name], props, handlers, example: examples[name], notes: [...(notes[name] ?? [])] };
}
