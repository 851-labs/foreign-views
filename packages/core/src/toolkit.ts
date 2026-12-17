import { kindsByName } from "./components";
import * as navigation from "./tags/navigation";
import * as metal from "./tags/metal";

/** Built-in host tags, excluding renderer helpers such as List. */
export type ComponentName = keyof typeof kindsByName;

/** Owning package segment for both the TypeScript constructor and the React and Solid bindings. */
export function toolkitFor(name: ComponentName): "appkit" | "metal" | "swiftui" {
  if (!Object.hasOwn(kindsByName, name)) throw Error("Unknown component " + name);
  if (Object.hasOwn(navigation, name)) return "appkit";
  if (Object.hasOwn(metal, name)) return "metal";
  return "swiftui";
}
