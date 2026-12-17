import { data, get, element, color, group, browse } from "../sdk/catalog.js";

let selection, current, tab = "ts";

function show() {
  if (!current) return;
  const d = current.declaration;
  const os = d.initializer.minimumMacOS || "26.0";
  get("headline").textContent = "✓  Checked for macOS " + os + "+";
  const samples = data.samples[current.id];
  get("swift").textContent = samples.call;
  get("command").textContent = "bun run swiftui " + selection.name + " --form " + current.id + " --emit";
  get("usage").textContent = (tab === "json" ? "This declaration is for one view." :
    "Use this example in " + (tab === "ts" ? "src/App.ts" : "src/App.tsx") + " of a " +
    (tab === "ts" ? "plain TypeScript" : tab === "react" ? "React" : "Solid") + " starter.") +
    " The command prints the declaration after checking your installed SDK.";
  for (const [prop, adapter] of Object.entries(d.adapters || {})) {
    const detail = adapter === "UnixMilliseconds" ? "integer milliseconds since the Unix epoch" :
      adapter === "SwiftUIColorRGBA8" ? "a 0xRRGGBBAA sRGB integer, including alpha" : adapter;
    get("usage").textContent += " The " + prop + " field uses " + detail + ".";
  }
  color(tab === "json" ? JSON.stringify({module:"SystemControls",views:[d]},null,2) : samples[tab]);
  get("message").textContent = "";
}
function display(view) {
  selection = view;
  const visible = !!view;
  get("name").textContent = visible ? view.name : "No matches";
  get("scope").textContent = visible ?
    view.forms.length + " checked " + (view.forms.length === 1 ? "call" : "calls") +
    "  ·  " + view.initializers + " public " + (view.initializers === 1 ? "initializer" : "initializers") :
    "Try another name or select All.";
  get("headline").textContent = "";
  const checked = !!view?.forms.length;
  current = view?.forms[0];
  get("available").hidden = !checked;
  get("missing").hidden = !visible || checked;
  const reasons = Object.entries(view?.skipped || {});
  get("why").hidden = !reasons.length;
  get("why").open = !checked;
  get("reasons").replaceChildren(...reasons.map(([reason,n]) => element("li", reason + " · " + n)));
  if (!checked) return;
  get("forms").replaceChildren(...view.forms.map(f => new Option(f.call + "  ·  " + f.id,f.id)));
  show();
}

get("stats").textContent = data.calls + " checked calls across " + data.supported + " of " + data.types +
  " view structs. Compiled for " + data.target + ".";
group("tabs","tab", value => {tab = value; show()});
get("forms").onchange = e => {current = selection.forms.find(f => f.id === e.target.value);show()};
browse({
  items: data.views, initial: "Toggle", display,
  count: view => view.forms.length,
  matches: (view,term) => view.forms.some(f => f.call.toLowerCase().includes(term) ||
    Object.keys(f.declaration.props).concat(Object.keys(f.declaration.events)).some(k => k.toLowerCase().includes(term))),
});
