// Development only. The release encoder validates the wire types independently.
import { components, style } from "./component-data.generated";
import { kindsByName } from "./components";
import type { Kind, Props } from "./schema";

type Shape = Record<string, { type: string; choices?: string[] }>;
const views = new Map<Kind, { name: string; props: Shape }>();
for (const name of Object.keys(components) as (keyof typeof components)[])
  views.set(kindsByName[name], { name, props: { ...style, ...components[name] } });

function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next.push(Math.min(row[j] + 1, next[j-1] + 1, row[j-1] + Number(a[i-1] !== b[j-1])));
    row = next;
  }
  return row[b.length];
}

function suggestion(props: Shape, key: string) {
  if (key === "onClick" && Object.hasOwn(props, "onPress")) return "onPress";
  if (key.length > 48) return;
  let best = Math.min(3, Math.ceil(key.length / 3)), result: string | undefined;
  for (const candidate in props) {
    if (key.startsWith("on") && !candidate.startsWith("on")) continue;
    const cost = distance(key.toLowerCase(), candidate.toLowerCase());
    if (cost < best) { result = candidate; best = cost; }
  }
  return result;
}

export function validateProps(kind: Kind, input: Props) {
  const view = views.get(kind);
  if (!view) return;
  const { name, props } = view;
  for (const key of Object.keys(input)) {
    if (key === "ref" || key === "hidden" || key === "sourceLocation" ||
        key === "text" && (kind === "text" || kind === "field") || key === "checked" && kind === "toggle" ||
        key === "coordinates" && kind === "mesh") continue;
    if (!Object.hasOwn(props, key)) {
      const hint = suggestion(props, key);
      throw TypeError(name + " has no prop " + key + "." + (hint ? " Did you mean " + hint + "?" : "") +
        " Run bun run describe " + name);
    }
    const value = input[key];
    if (value == null) continue;
    const { type, choices } = props[key];
    if (key.startsWith("on") && typeof value !== "function") throw TypeError(name + "." + key + " expects a handler");
    if ((type === "number" || type === "boolean" || type === "string") && typeof value !== type ||
        choices && (typeof value !== "string" || !choices.includes(value)))
      throw TypeError(name + "." + key + " expects " + type);
  }
}
