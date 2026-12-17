import navigation from "./generated/navigation.json";
import { fragmentOf, pathOf } from "./site";

export interface Heading {
  id: string;
  title: string;
  /** Heading level in the article. Ordinary sections default to h2. */
  level?: number;
  code?: boolean;
  members?: Heading[];
}

export interface Page {
  id: string;
  path: string;
  title: string;
  description: string;
  group: string;
  headings: Heading[];
}

const anchors: ReadonlyMap<string, string> = new Map(Object.entries(navigation.anchors));
export const pages = new Map<string, Page>(navigation.metadata.map(item => [item.id, item]));
export const routes = new Map([...pages.values()].map(page => [page.path, page]));

export function owner(id: string) {
  const guide = id.split("--", 1)[0];
  return pages.has(guide) ? guide : anchors.get(id);
}

export function destination(id: string) {
  const guide = owner(id);
  if (!guide) throw Error("Unknown documentation target " + id);
  return { guide, path: pages.get(guide)!.path, hash: guide === id ? "" : fragmentOf(id) };
}

export function href(id: string) {
  const { path, hash } = destination(id);
  return pathOf(path) + (hash ? "#" + hash : "");
}
