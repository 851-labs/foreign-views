import type { ApiEntry } from "../../src/reference/model";
import type { Binding } from "./ts-source";
import { core } from "./notes/core";
import { appkit } from "./notes/appkit";
import { jsx } from "./notes/jsx";
import { native } from "./notes/native";

export type Note = Pick<ApiEntry, "summary" | "details" | "examples" | "links" | "terms">;
export type Notes = Record<string, Note>;

export const notes: Notes = { ...core, ...appkit, ...jsx, ...native };
export function noteKey({ endpoint, name, source }: Binding) {
  // A constructor and two independent JSX bindings can share a toolkit and name.
  const owner = endpoint.renderer ? endpoint.name + "/" + endpoint.renderer : endpoint.name;
  const key = owner + "." + name;
  return key === "core.Action" && source.includes("/inspect/protocol.ts#") ? "core.inspect.Action" : key;
}
