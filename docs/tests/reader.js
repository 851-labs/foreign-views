// WKWebView runs this as the body of an async function in a fresh page.
const $ = selector => document.querySelector(selector);
const offline = location.protocol === "file:";
let checks = 0;
async function expect(description, test) {
  const deadline = performance.now() + 10000;
  while (!test()) {
    if (performance.now() > deadline) throw Error(description + " failed at " + location.href);
    await new Promise(resolve => setTimeout(resolve, 35));
  }
  checks++;
}
function key(target, key, options = {}) {
  target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options }));
}
function type(input, text) {
  // Drive React's native input listener without mutating the system pasteboard.
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, text);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}
async function search(term, web, file, focus) {
  key(document, "k", { metaKey: true });
  await expect("search focus", () => $(".query input") === document.activeElement);
  const input = $(".query input");
  const target = offline ? file : web;
  type(input, term);
  await expect("first result for " + term, () => $("#match-0")?.getAttribute("href") === target);
  if ($("#match-1")) {
    key(input, "ArrowDown");
    await expect("select second", () => $("#match-1")?.getAttribute("aria-selected") === "true");
    key(input, "ArrowUp");
    await expect("select first", () => $("#match-0")?.getAttribute("aria-selected") === "true");
  }
  key(input, "Enter");
  await expect("open " + term, () => !$("dialog[open]") && location.href.endsWith(target)
    && document.activeElement?.id === focus);
}
const fits = () => document.documentElement.scrollWidth === innerWidth;
await expect("interactive home", () => $(".enhanced") && fits());
await document.fonts.ready;
await expect("bundled typeface", () => [...document.fonts].some(font =>
  font.family.includes("Inter") && font.status === "loaded"));
const mobile = innerWidth <= 900;
async function menu() {
  if (!mobile) return;
  $("button.menu").click();
  await expect("navigation focus", () => document.activeElement?.closest("#topics"));
}
if (mobile) {
  await menu();
  key(document.activeElement, "Escape");
  await expect("return focus", () => document.activeElement === $("button.menu"));
}

let copied;
Object.defineProperty(navigator, "clipboard", { value: { writeText: async text => { copied = text; } } });
$(".page-actions .page-copy").click();
await expect("copy page as Markdown", () => copied?.includes("# Quick start")
  && copied.includes("bun run dev mail") && copied.includes('<Menu variant="context"') && !copied.includes("Copy page"));
const compact = innerWidth <= 1130;
if (compact) {
  $(".more-tools summary").click();
  await expect("page tools open", () => $(".more-tools").open);
  $("h1").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
  await expect("dismiss page tools outside", () => !$(".more-tools").open);
  $(".more-tools summary").click();
}
$(compact ? ".more-tools .view-markdown" : ".outline .view-markdown").click();
await expect("view the same Markdown", () => $(".markdown-window[open] textarea")?.value === copied);
$(".markdown-window .icon-button").click();
await expect("close Markdown", () => !$("dialog[open]"));
await menu();
for (const mode of ["dark", "light"]) {
  $('.theme button[aria-label="' + (mode === "dark" ? "Dark" : "Light") + '"]').click();
  await expect(mode + " theme", () => document.documentElement.dataset.theme === mode);
}
if (mobile) {
  key($("#topics"), "Escape");
  await expect("drawer closed", () => !$(".nav-open"));
}
await search("SidebarItem.onExpandedChange", "/api/components/sidebar-item#onExpandedChange",
  "#api-components-sidebar-item--onExpandedChange", "onExpandedChange");
await expect("visible callback", () => {
  const top = $("#onExpandedChange").getBoundingClientRect().top;
  return top >= (mobile ? $("header").getBoundingClientRect().bottom : 0) && top < innerHeight
    && $("#onExpandedChange pre").textContent.includes("(expanded: boolean) => void");
});
await menu();
await expect("current API in view", () => {
  const bounds = $("#topics").getBoundingClientRect();
  const link = $("#topics a[aria-current]").getBoundingClientRect();
  return link.top >= bounds.top && link.bottom <= bounds.bottom;
});
if (mobile) {
  key($("#topics"), "Escape");
  await expect("return to callback", () => !$(".nav-open"));
}
if (!compact) await expect("active events section", () =>
  $(".outline a[aria-current]")?.getAttribute("href").endsWith("section-events"));
$(".api-page .related a[href$='keep-folders-open']").click();
await expect("guide focus", () => document.activeElement?.id === "keep-folders-open");
for (let step = 2; step <= 5; step++) {
  $(".library-controls button:last-child").click();
  await expect("walkthrough step " + step, () => $(".library-controls span").textContent === step + " of 5");
}
$(".library-frame:not([hidden]) button").click();
await expect("preview", () => $("dialog.preview[open] img")?.naturalWidth > 0);
$(".preview .close").click();
await expect("close preview", () => !$("dialog[open]"));
$("#mail-guide button[data-renderer=solid]").click();
const source = () => $("#library-solid pre[data-file='Solid.tsx'] code");
await expect("Solid source", () => location.hash.endsWith("library-solid")
  && !$("#library-solid").hidden && source()?.textContent.includes("@foreign-views/solid"));
source().closest(".snippet").querySelector(".copy").click();
await expect("copy complete file", () => copied === source().textContent);
history.back();
await expect("Back to member", () => document.activeElement?.id === "onExpandedChange");
await search("@foreign-views/solid.ListProps.children", "/api/packages/solid#ListProps--children",
  "#api-packages-solid--ListProps--children", "ListProps--children");
await expect("open nested details", () => document.activeElement?.closest("details")?.open && fits());
await expect("appearance survives navigation", () => document.documentElement.dataset.theme === "light");
await search("keep folders open", "/mail#keep-folders-open", "#keep-folders-open", "keep-folders-open");

async function openPage(path) {
  await menu();
  const link = $('#topics a[href="' + (offline ? "#" : "/") + path + '"]');
  link.scrollIntoView({ block: "nearest" });
  link.click();
  await expect("open " + path, () => $("article")?.id === path && !$(".nav-open"));
}
await openPage("api");
await expect("API directory", () => $(".api-filter:not([hidden])") && fits());
type($(".api-filter input"), "nsbutton");
await expect("API filter", () => $(".api-results a strong")?.textContent === "NSButton");
await openPage("apps");
await expect("example app directory", () => $(".app-finder form:not([hidden])") && fits());
type($(".app-search input"), "SidebarItem");
await expect("filter to Mail", () => document.querySelectorAll(".app-gallery a").length === 1
  && $(".app-gallery a")?.getAttribute("href").endsWith("#mail"));
$(".app-count button").click();
await expect("clear filter", () => document.activeElement === $(".app-search input")
  && document.querySelectorAll(".app-gallery a").length > 1);
return checks;
