import type { ApiEntry } from "../../src/reference/model";
import { core } from "./notes/core";
import { appkit } from "./notes/appkit";
import { jsx } from "./notes/jsx";
import { native } from "./notes/native";

export type Note = Pick<ApiEntry, "summary" | "details" | "examples" | "links" | "terms">;
export type Notes = Record<string, Note>;

export const notes: Notes = { ...core, ...appkit, ...jsx, ...native };
export function noteKey(packageName: string, name: string, source: string) {
  const key = packageName + "." + name;
  return key === "core.Action" && source.endsWith("inspect/protocol.ts") ? "core.inspect.Action" : key;
}
export function lookup(packageName: string, name: string, source: string): Note | undefined {
  return notes[noteKey(packageName, name, source)];
}
