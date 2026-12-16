const reserved = new Set(["ForeignViewsModules", "ForeignViewsNative", "SwiftUI", "AppKit", "Swift", "Foundation",
  "NativeContext","NativeBindingUpdate","NativeValues","NativeValueAdapter","Binding","NativeRegistrar","NativeChildren","NativeComponent","NativeControllerComponent","NativeSwiftComponent","ForeignViewsBindings",
  "NativeService","NativeServiceOperation","NativeServiceFailure","NativeRecord","NativeFieldValue","NativeBudget","Codable","Sendable","Equatable","Encodable","Decodable",
  "String","Int","Double","Bool","Optional","Decoder","NativeCall","NativeModuleError","View","AnyView","ModuleView","NativeSlots","SlottedView","NativeProps","NativeDefinition","Any","Type","Self","Protocol"]);

export function object(raw: unknown, name: string): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw Error("Expected an object for " + name);
  return raw as Record<string, unknown>;
}
export function keys(raw: Record<string, unknown>, permitted: string[]) {
  for (const key of Object.keys(raw)) if (!permitted.includes(key)) throw Error("Unexpected key " + key);
}
export function identifier(raw: unknown) {
  if (typeof raw !== "string" || !/^[A-Z][a-zA-Z0-9_]{0,63}$/.test(raw) || reserved.has(raw))
    throw Error("Expected a unique Swift type or module identifier starting with an uppercase letter");
  return raw;
}

export function minimumVersion(value: unknown) {
  if (value === undefined) return;
  if (typeof value !== "string" || !/^(?:2[6-9]|[3-9][0-9])\.(?:0|[1-9][0-9]?)$/.test(value))
    throw Error("Expected a minimumMacOS string such as 26.1");
  return value;
}

export type Adapters = Readonly<Record<string,string>>;
export function adapterFor(adapters: Adapters | undefined, key: string) {
  return adapters && Object.hasOwn(adapters,key) ? adapters[key] : undefined;
}

export function adapted(adapters: Adapters | undefined, field: string, expression: string, binding = false) {
  const name = adapterFor(adapters, field);
  return name ? "NativeValues." + (binding ? "binding" : "value") + "(" + name + ".self, " + expression + ")" : expression;
}
