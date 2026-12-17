import { browse, color, data, element, get, group } from "../sdk/catalog.js";
import { draft, emitCommand, snippet } from "./selection";

const defaults = {
  NSSlider: ["minValue", "maxValue", "isContinuous", "doubleValue"],
  NSStepper: ["minValue", "maxValue", "increment", "doubleValue"],
  NSSwitch: ["state"],
  NSButton: ["title"],
  NSDatePicker: ["dateValue"],
  NSColorWell: ["color"],
  NSTextField: ["isEditable", "stringValue"],
};
const sessions = new Map();
let entry, state, tab = "json";

function reset() {
  const choices = (defaults[entry.name] || []).filter(k => entry.fields.some(f => f.name === k));
  const event = !choices.length || entry.name === "NSTextField" ? "" :
    entry.name === "NSButton" ? ":press" : choices.at(-1);
  state = { choices, event };
  sessions.set(entry, state);
}

function describe(field) {
  const detail = field.adapter === "UnixMilliseconds" ? "integer · Unix milliseconds" :
    field.adapter === "AppKitColorRGBA8" ? "integer · 0xRRGGBBAA" : field.type;
  return field.owner + " · " + detail + (field.minimumMacOS ? " · macOS " + field.minimumMacOS + "+" : "");
}

function show() {
  const { choices, event } = state;
  const selection = { props: choices, bind: event && event !== ":press" ? event : undefined, press: event === ":press" };
  const message = selection.bind ? "onChange receives the current " + selection.bind + " when the control fires. Check that this control sends the action you need." :
    selection.press ? "onPress receives the action with no payload." : "Foreign Views writes your values to AppKit in this order.";
  get("feedback").textContent = message;
  get("message").textContent = "";
  get("headline").textContent = "";
  get("error").textContent = "";
  get("export").hidden = true;
  get("output").replaceChildren();
  get("command").textContent = "";
  if (!choices.length && !selection.press) return;
  try {
    const manifest = draft(entry, selection);
    const version = manifest.views[0].control.minimumMacOS || "26.0";
    get("headline").textContent = "macOS " + version + "+";
    get("command").textContent = emitCommand(entry, selection);
    color(tab === "json" ? JSON.stringify(manifest,null,2) : snippet(entry,selection,tab));
    get("usage").textContent = tab === "json" ?
      "In a starter, save the verified declaration as src/native/module.json or merge its view into an existing module. List ./src/native in foreign-views.json at the project root. Generate the TypeScript API with bun run modules." :
      "Use this " + (tab === "ts" ? "factory in a .ts file" : "component in a .tsx file") +
      " beside foreign-views.generated.ts after exporting the module. Supply initial values appropriate to the control.";
    get("export").hidden = false;
  } catch (error) {
    get("error").textContent = error.message;
  }
}

function button(icon, label, disabled, action) {
  const b = element("button", icon);
  b.setAttribute("aria-label", label);
  b.title = label;
  b.disabled = disabled;
  b.onclick = action;
  return b;
}

function update() {
  const { choices } = state;
  if (!choices.includes(state.event) && state.event !== ":press") state.event = "";
  for (const box of get("options").querySelectorAll("input")) box.checked = choices.includes(box.value);
  get("order").replaceChildren(...choices.map((key, i) => {
    const li = document.createElement("li");
    function move(to) {
      choices.splice(i, 1);
      if (to !== undefined) choices.splice(to, 0, key);
      update();
      const next = get("order").children[to ?? Math.min(i,choices.length-1)];
      if (next) {
        const buttons = next.children;
        const j = to === undefined ? 3 : to < i ? 1 : 2;
        (buttons[j].disabled ? buttons[j === 1 ? 2 : 1] : buttons[j]).focus();
      } else get("clear").focus();
    }
    li.append(element("code", key),
      button("↑", "Move " + key + " up", i === 0, () => move(i-1)),
      button("↓", "Move " + key + " down", i === choices.length-1, () => move(i+1)),
      button("×", "Remove " + key, false, () => move()));
    return li;
  }));
  get("hint").hidden = choices.length > 0;
  const action = get("action");
  action.replaceChildren(new Option("No event",""),new Option("onPress()",":press"),
    ...choices.map(key => new Option("onChange(" + key + ")",key)));
  action.value = state.event;
  show();
}

function options() {
  const term = get("find").value.trim().toLowerCase();
  const fields = entry.fields.filter(f => (f.name + " " + describe(f)).toLowerCase().includes(term));
  get("options").replaceChildren(...fields.map(field => {
    const label = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.value = field.name;
    box.checked = state.choices.includes(field.name);
    box.onchange = () => {
      if (box.checked) state.choices.push(field.name);
      else state.choices = state.choices.filter(key => key !== field.name);
      update();
    };
    const title = element("span","");
    title.append(element("code",field.name), element("small",describe(field)));
    label.append(box, title);
    return label;
  }));
  if (!fields.length) get("options").append(element("p","No matching properties."));
}

function display(control) {
  entry = control;
  get("headline").textContent = "";
  get("name").textContent = control ? control.name : "No matches";
  const count = control?.fields.length || 0;
  const reasons = Object.entries(control?.skipped || {});
  get("scope").textContent = control ? count + " checked setters · " + reasons.length + " skipped" :
    "Try another name or select All.";
  get("why").hidden = !reasons.length;
  get("why").open = !count;
  get("reasons").replaceChildren(...reasons.map(([key,why]) => element("li",key + " · " + why)));
  get("available").hidden = !count;
  get("missing").hidden = !control || count > 0;
  if (!count) return;
  state = sessions.get(control);
  if (!state) reset();
  get("find").value = "";
  options();
  get("options").scrollTop = 0;
  update();
}

get("stats").textContent = data.setters + " checked setters across " + data.supported + " of " + data.types +
  " NSControl subclasses. Compiled for " + data.target + ".";
get("clear").onclick = () => { state.choices = []; state.event = ""; update(); };
get("reset").onclick = () => { reset(); get("find").value = ""; options(); update(); };
get("find").oninput = options;
get("action").onchange = e => { state.event = e.target.value; show(); };
group("tabs","tab", value => { tab = value; show(); });
browse({
  items: data.controls, initial: "NSSlider", display, count: control => control.fields.length,
  matches: (control,term) => control.fields.some(f => f.name.toLowerCase().includes(term)),
});
