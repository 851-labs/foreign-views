import { adapted, adapterFor, minimumVersion, type Adapters } from "./manifest";
import type { NativeDefinition } from "./modules";
import { scalar } from "./records";

export interface ControlProperty {
  property: string;
  value: string;
}
export interface AppKitControl {
  type: string;
  properties: ControlProperty[];
  action?: string;
  minimumMacOS?: string;
}

// Projection and NSViewRepresentable own these properties. Target-action is
// managed by the generated class. Neither may have a second writer.
const reserved = new Set([
  "target","action","delegate","cell","isEnabled","isHidden","alphaValue","toolTip",
  "accessibilityLabel","accessibilityHidden","translatesAutoresizingMaskIntoConstraints",
  "autoresizesSubviews","needsLayout","needsDisplay","needsUpdateConstraints","self","super",
]);
const aliases = new Set(["objectValue","stringValue","integerValue","doubleValue","floatValue","intValue","state","dateValue","color"]);

export function controlMember(name: string) {
  return /^[a-z][a-zA-Z0-9_]{0,63}$/.test(name) && !reserved.has(name) && !Object.hasOwn(Object.prototype,name);
}

function record(input: unknown, keys: string[]) {
  if (!input || typeof input !== "object" || Array.isArray(input) ||
      Object.keys(input).some(k => !keys.includes(k))) throw Error("Invalid AppKit control declaration");
  return input as Record<string, unknown>;
}

export function parseControl(raw: unknown, spec: NativeDefinition): AppKitControl {
  const input = record(raw,["type","properties","action","minimumMacOS"]);
  const {type,action} = input;
  if (typeof type !== "string" || !/^NS[A-Z][A-Za-z0-9]{0,61}$/.test(type))
    throw Error("Use the name of an AppKit control such as NSSlider");
  const minimumMacOS = minimumVersion(input.minimumMacOS);
  if (spec.records || spec.commands || spec.binary || spec.children)
    throw Error("Use a Swift component for custom AppKit data, commands or children");
  if (!Array.isArray(input.properties) || input.properties.length > 64)
    throw Error("List up to 64 AppKit properties in assignment order");
  const keys = new Set(Object.keys(spec.props));
  const members = new Set<string>();
  const properties = input.properties.map(raw => {
    const {property,value} = typeof raw === "string" ? {property:raw,value:raw} : record(raw,["property","value"]);
    if (typeof property !== "string" || !controlMember(property) || members.has(property))
      throw Error("Expected an unused AppKit property. Set host fields such as isEnabled through layout.");
    if (typeof value !== "string" || !keys.delete(value) || !scalar(spec.props[value]))
      throw Error("Expected a required scalar prop for " + property);
    if (property === "state" && spec.props[value] !== "boolean")
      throw Error("AppKit on/off state requires a boolean prop");
    members.add(property);
    return { property, value };
  });
  if (keys.size) throw Error("Unused control props " + [...keys].join(", "));
  const valueIndex = properties.findIndex(p => aliases.has(p.property));
  if (properties.filter(p => aliases.has(p.property)).length > 1) throw Error("Choose one control value property");
  if (valueIndex >= 0 && properties.some((p,i) => i > valueIndex && ["minValue","maxValue"].includes(p.property)))
    throw Error("Set the control range before setting its value");
  const bindings = Object.entries(spec.bindings ?? {});
  if (action !== undefined && (typeof action !== "string" || spec.events[action] !== "void"))
    throw Error("A discrete action needs a declared void event");
  if (bindings.length + Number(action !== undefined) !== Object.keys(spec.events).length ||
      Object.keys(spec.events).length > 1)
    throw Error("AppKit target-action supports one binding or one void event");
  return { type,properties,...(action && {action}),...(minimumMacOS && {minimumMacOS}) };
}

const member = (name: string) => "control.`" + name + "`";
const field = (key: string) => "options.`" + key + "`";

/** Extra guards run before a packet can affect any live object. */
export function controlGuards(control: AppKitControl) {
  const values = new Map(control.properties.map(p => [p.property,"self.`" + p.value + "`"]));
  const guards = [];
  if (values.has("minValue") && values.has("maxValue"))
    guards.push(values.get("minValue") + " <= " + values.get("maxValue"));
  if (control.type === "NSStepper" && values.has("increment"))
    guards.push(values.get("increment") + " > 0");
  if (values.has("numberOfTickMarks"))
    guards.push("(0...4096).contains(" + values.get("numberOfTickMarks") + ")");
  return guards.map(g => "        guard " + g + " else { throw NativeModuleError.invalidValue }");
}

export function controlBody(type: string, control: AppKitControl, bindings: NativeDefinition["bindings"], updates: string[],
                            adapters?: Adapters) {
  const bound = control.properties.find(p => Object.hasOwn(bindings ?? {}, p.value));
  const active = !!(control.action || bound);
  const lines = ["", ...(control.minimumMacOS ? ["@available(macOS " + control.minimumMacOS + ", *)"] : []),
    "@MainActor private final class " + type + "Factory: NSObject, NativeComponent {",
    "    typealias Options = " + type + "Options",
    "    private let control = AppKit." + control.type + "(frame: .zero)",
    "    var view: NSView { control as NSControl }",
    ...(active ? ["    private let context: NativeContext", "    private var applying = false"] : []),
    ...updates,
    "    init(context: NativeContext) {",
    ...(active ? ["        self.context = context"] : []),
    "        super.init()",
    ...(active ? ["        control.target = self", "        control.action = #selector(changed(_:))"] : []),
    "    }",
    "    func update(_ options: Options) {",
    ...(active ? ["        applying = true", "        defer { applying = false }"] : []),
  ];
  for (const [index,p] of control.properties.entries()) {
    const destination = member(p.property);
    const source = bound === p ?
      'context.boundValue("' + p.value + '", fallback: ' + field(p.value) + ')' : field(p.value);
    const value = p.property === "state" ? source + " ? NSControl.StateValue.on : .off" : adapted(adapters,p.value,source);
    lines.push("        let v" + index + " = " + value,
      "        if " + destination + " != v" + index + " { " + destination + " = v" + index + " }");
  }
  lines.push("    }");
  if (active) {
    lines.push("    @objc private func changed(_ sender: NSControl) {",
      "        guard !applying, sender === control else { return }");
    if (bound) {
      const read = member(bound.property) + (bound.property === "state" ? " == .on" : "");
      const adapter = adapterFor(adapters,bound.value);
      if (adapter) lines.push(
        '        if let next = NativeValues.edit(' + adapter + '.self, ' + read + ', in: context, field: "' + bound.value + '"),',
        '           next != ' + read + ' {',
        '            applying = true', '            defer { applying = false }',
        '            ' + read + ' = next', '        }');
      else lines.push('        context.setBoundValue("' + bound.value + '", ' + read + ')');
    } else lines.push('        context.emit("' + control.action + '")');
    lines.push("    }", "    func dismantle() {", "        control.target = nil", "        control.action = nil", "    }");
  }
  lines.push("}");
  return lines;
}
