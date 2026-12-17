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
await expect("Foreign Views home link", () => {
  const brand = $(".brand");
  return brand.textContent.trim() === "Foreign Views" && $(".brand img")?.naturalWidth > 0 &&
    brand.getBoundingClientRect().height === $(".brand img").offsetHeight &&
    brand.getAttribute("href") === (offline ? "#quickstart" : "/");
});
const mobile = innerWidth <= 900;
const compact = innerWidth <= 1130;
await expect("smooth text and matching icons", () =>
  getComputedStyle(document.body).webkitFontSmoothing === "antialiased" &&
  $(".snippet.shell .filename > .tabler-icon-terminal") &&
  [".page-actions .page-copy", ".snippet.shell .copy", ".snippet:not(.shell) .copy"].every(selector =>
    $(selector + " .tabler-icon-copy")?.getAttribute("aria-hidden") === "true"));
await expect("lighter headings with regular body text", () =>
  getComputedStyle($("article h1")).fontWeight === "600" &&
  getComputedStyle($("article p")).fontWeight === "400");
if (!mobile) await expect("compact navigation", () =>
  (compact ? ["#topics a"] : ["#topics a", ".outline nav a"]).every(selector => {
    const link = $(selector);
    return getComputedStyle(link).fontSize === "13px" && link.offsetHeight === 28;
  }));
async function menu() {
  if (!mobile) return;
  $("button.menu").click();
  await expect("navigation focus", () => document.activeElement?.closest("#topics"));
}
if (mobile) {
  await menu();
  await expect("roomy navigation on phones", () => $("#topics a").offsetHeight >= 40);
  key(document.activeElement, "Escape");
  await expect("return focus", () => document.activeElement === $("button.menu"));
}

let copied;
Object.defineProperty(navigator, "clipboard", { value: { writeText: async text => { copied = text; } } });
$(".page-actions .page-copy").click();
await expect("copy page as Markdown", () => copied?.includes("# Quick start")
  && copied.includes("bun run dev mail") && copied.includes('<Menu variant="context"') && !copied.includes("Copy page"));
if (compact) {
  $(".more-tools summary").click();
  await expect("page tools open", () => $(".more-tools").open);
  $("h1").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
  await expect("dismiss page tools outside", () => !$(".more-tools").open);
  $(".more-tools summary").click();
}
const markdown = $(compact ? ".more-tools .view-markdown" : ".outline .view-markdown");
if (offline) {
  markdown.click();
  await expect("view the same Markdown", () => $(".markdown-window[open] textarea")?.value === copied);
  $(".markdown-window .icon-button").click();
  await expect("close Markdown", () => !$("dialog[open]"));
} else {
  await expect("direct Markdown link", () => markdown.pathname === location.pathname + ".md");
  const response = await fetch(markdown.href);
  const body = await response.text();
  await expect("same Markdown as Copy page", () => response.ok && body === copied);
  if (compact) $(".more-tools summary").click();
}
const dark = matchMedia("(prefers-color-scheme: dark)");
const background = element => getComputedStyle(element).backgroundColor;
const codeBackground = () => dark.matches ? "rgb(29, 29, 28)" : "rgb(255, 255, 255)";
const systemAppearance = () => !$(".theme, [aria-label='Appearance'], [data-theme]") &&
  background(document.body) === (dark.matches ? "rgb(22, 22, 21)" : "rgb(255, 255, 255)");
await expect("follow system appearance", systemAppearance);
await expect("code follows system appearance", () =>
  [...document.querySelectorAll(".snippet pre")].every(pre => background(pre) === codeBackground()));
await search("SidebarItem.onExpandedChange", "/api/components/sidebar-item#onExpandedChange",
  "#api-components-sidebar-item--onExpandedChange", "onExpandedChange");
if (!offline) await expect("member links open the containing Markdown page", () =>
  $(".outline .view-markdown")?.getAttribute("href") === "/api/components/sidebar-item.md");
await expect("API signature follows system appearance", () => background($("#onExpandedChange pre")) === codeBackground());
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
await expect("appearance survives navigation", systemAppearance);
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
$(".brand").focus();
await expect("focus home link", () => document.activeElement === $(".brand"));
$(".brand").click();
await expect("return to Quick start", () => $("article")?.id === "quickstart" && fits());
return checks;
