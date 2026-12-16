import navigation from "./generated/navigation.json";
import { pathOf } from "./site";

const anchors: ReadonlyMap<string, string> = new Map(Object.entries(navigation.anchors));
export const pages = new Map(navigation.metadata.map(item => [item.id, item]));

export function owner(id: string) {
  return anchors.get(id);
}

export function destination(id: string) {
  const guide = owner(id);
  if (!guide) throw Error("Unknown documentation target " + id);
  return { guide, hash: guide === id ? "" : id };
}

export function href(id: string) {
  const { guide, hash } = destination(id);
  return pathOf(guide) + (hash ? "#" + hash : "");
}
