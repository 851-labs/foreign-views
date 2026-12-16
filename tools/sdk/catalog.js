export const get = id => document.getElementById(id);
export const data = JSON.parse(get("data").textContent);
const short = matchMedia("(max-width:685px)");
export function element(tag, value, cls) {
  const node = document.createElement(tag);
  node.textContent = value;
  if (cls) node.className = cls;
  return node;
}
export function color(code) {
  const pattern = /"(?:[^"\\]|\\.)*"|\b(?:export|import|default|const|return|from|as|function|new|true|false|null)\b|\b\d+(?:\.\d+)?\b/g;
  const node = get("output");
  node.replaceChildren();
  let last = 0;
  for (const item of code.matchAll(pattern)) {
    node.append(code.slice(last,item.index),element("span",item[0],item[0][0] === '"' ? "string" : /^\d/.test(item[0]) ? "num" : "kw"));
    last = item.index + item[0].length;
  }
  node.append(code.slice(last));
}
export function group(id, key, change) {
  for (const b of get(id).children) b.onclick = () => {
    for (const button of get(id).children) button.setAttribute("aria-pressed",String(button === b));
    change(b.dataset[key]);
  };
}

get("search").onkeydown = e => {if (e.key === "ArrowDown" || e.key === "Enter") {
  e.preventDefault();
  if (short.matches) get("compact").focus();
  else get("list").querySelector('[aria-current="true"]')?.focus();
}};
document.addEventListener("keydown", e => {
  if (e.key !== "/" || e.metaKey || e.ctrlKey || document.activeElement?.matches("input,textarea,select,[contenteditable]")) return;
  e.preventDefault();get("search").focus();
});
for (const b of document.querySelectorAll("[data-copy]")) b.onclick = async () => {
  const source = get(b.dataset.copy);
  try {
    await navigator.clipboard.writeText(source.textContent);
    get("message").textContent = "Copied";
  } catch {
    const range = document.createRange();
    range.selectNodeContents(source);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    get("message").textContent = "Selected. Press ⌘C to copy.";
  }
};

export function browse({items, initial, display, count, matches}) {
  const list = get("list"), compact = get("compact");
  let filter = "all", current;
  get("sdk").textContent = "macOS " + data.sdk + " SDK";

  function choose(item) {
    current = item;
    for (const b of list.children) b.setAttribute("aria-current",String(b.dataset.name === item?.name));
    compact.value = item?.name || "";
    display(item);
  }

  function refresh() {
    const term = get("search").value.trim().toLowerCase();
    const subset = items.filter(item => {
      if (filter === "ok" && !count(item) || filter === "other" && count(item)) return false;
      return item.name.toLowerCase().includes(term) || matches(item,term);
    });
    get("status").textContent = subset.length + " of " + items.length + " controls";
    list.replaceChildren(...subset.map(item => {
      const button = document.createElement("button");
      button.dataset.name = item.name;
      const size = count(item);
      button.setAttribute("aria-label",item.name + (size ? ", " + size + " checked" : ", needs Swift"));
      button.append(element("i","",size ? "ok" : "missing"),element("span",item.name),
        element("small",size ? String(size) : "—"));
      button.onclick = () => {
        choose(item);
        if (!short.matches) window.scrollTo(0,0);
      };
      return button;
    }));
    compact.replaceChildren(...subset.map(item => new Option(item.name + " · " +
      (count(item) ? count(item) + " checked" : "Needs Swift"),item.name)));
    compact.disabled = !subset.length;
    compact.onchange = () => choose(subset.find(v => v.name === compact.value));
    const target = term || initial.toLowerCase();
    choose(subset.find(v => v.name.toLowerCase() === target) || subset[0]);
    const active = list.querySelector('[aria-current="true"]');
    if (active && !short.matches) list.scrollTop = active.offsetTop - list.offsetTop - list.clientHeight * 0.45;
  }

  function size() {
    compact.hidden = !short.matches;
    if (current) compact.value = current.name;
  }
  short.addEventListener("change", size);
  size();
  group("choices","filter", value => { filter = value; refresh(); });
  get("search").oninput = refresh;
  refresh();
}
