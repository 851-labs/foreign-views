// WKWebView runs this as the body of an async function in a fresh page.
// Windowless WebKit suspends animation frames. Supply ticks for overlay focus
// and dismissal while testing offscreen, without changing the shipped reader.
if (document.hidden) {
  window.requestAnimationFrame = fn => setTimeout(() => fn(performance.now()), 16);
  window.cancelAnimationFrame = id => clearTimeout(id);
}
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
  input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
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
    await expect("select second", () => $("#match-1")?.hasAttribute("data-highlighted"));
    key(input, "ArrowUp");
    await expect("select first", () => $("#match-0")?.hasAttribute("data-highlighted"));
  }
  key(input, "Enter");
  await expect("open " + term, () => !$(".dialog[data-open]") && location.href.endsWith(target)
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
async function pageTools() {
  $(".page-tools-trigger").click();
  await expect("page tools open", () => $(".more-tools[data-open] .view-markdown"));
}
const toolsClosed = () => $(".page-tools-trigger").getAttribute("aria-expanded") === "false";
if (compact) {
  await pageTools();
  for (const name of ["pointerdown", "pointerup", "click"]) {
    $("h1").dispatchEvent(new PointerEvent(name, { bubbles: true, composed: true, pointerType: "mouse" }));
  }
  await expect("dismiss page tools outside", toolsClosed);
}
async function checkPageMarkdown() {
  if (compact) await pageTools();
  const markdown = $(compact ? ".more-tools[data-open] .view-markdown" : ".outline .view-markdown");
  if (offline) {
    markdown.click();
    await expect("view the same Markdown", () => $(".markdown-window[data-open] textarea")?.value === copied);
    $(".markdown-window .icon-button").click();
    await expect("close Markdown", () => !$(".dialog[data-open]"));
  } else {
    await expect("direct Markdown link", () => markdown.pathname === location.pathname + ".md");
    const response = await fetch(markdown.href);
    const body = await response.text();
    await expect("same Markdown as Copy page", () => response.ok && body === copied);
    if (compact) {
      $(".page-tools-trigger").click();
      await expect("close page tools", toolsClosed);
    }
  }
}
await checkPageMarkdown();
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
// The two code blocks share a renderer, but keyboard focus stays in the
// tablist being operated. The Library walkthrough has independent controls.
{
  const callback = $("#onExpandedChange");
  const url = location.href, y = scrollY;
  const blocks = [...document.querySelectorAll(".api-page .snippet-tabs:not([data-section])")].map(root => ({
    root,
    tabs: [...root.querySelectorAll(":scope > .filename > [role=tablist] button[role=tab]")],
    panels: [...root.querySelectorAll(":scope > [role=tabpanel]")],
    copy: root.querySelector(":scope > .filename > button.copy"),
  }));
  const labels = ["React", "Solid"];
  const visible = el => el.getClientRects().length > 0;
  const code = panel => panel.querySelector(".snippet > pre").textContent;
  function joinsCode(tab, panel) {
    const pre = panel.querySelector(".snippet > pre");
    const style = getComputedStyle(tab);
    const line = getComputedStyle(tab.closest(".filename")).borderRightColor;
    return style.borderRightWidth === "1px" && style.borderRightColor === line &&
      (tab === tab.parentElement.firstElementChild || style.borderLeftColor === line) &&
      style.backgroundColor === getComputedStyle(pre).backgroundColor &&
      Math.abs(tab.getBoundingClientRect().bottom - pre.getBoundingClientRect().top) < 1;
  }
  await expect("renderer tabs and copy in both snippet headers", () => blocks.length === 2 &&
    blocks.every(({ tabs, panels, copy }) => copy && visible(copy) && panels.length === 2 && tabs.length === 2 &&
      tabs.every((tab, i) => visible(tab) && tab.textContent.trim() === labels[i] &&
        document.getElementById(tab.getAttribute("aria-controls")) === panels[i])));
  const [imports, example] = blocks;
  function selected(index) {
    return fits() && blocks.every(({ tabs, panels }) => tabs.every((tab, i) =>
      tab.getAttribute("aria-selected") === String(i === index) && tab.tabIndex === (i === index ? 0 : -1) &&
      panels[i].hidden === (i !== index) && visible(panels[i]) === (i === index) &&
      (i !== index || joinsCode(tab, panels[i])))) &&
      code(imports.panels[index]).includes("@foreign-views/" + labels[index].toLowerCase()) &&
      code(example.panels[index]).includes(index ? "createSignal" : "useState") &&
      [...example.root.querySelectorAll(".filename")].filter(visible).length === 1 &&
      !example.panels[index].innerText.split("\n").some(line => line.trim() === labels[index]);
  }
  async function copySelected(index) {
    for (const block of blocks) {
      copied = undefined;
      block.copy.click();
      await expect("copy active " + labels[index] + (block === imports ? " import" : " example"),
        () => copied === code(block.panels[index]));
    }
  }
  await expect("React selected with one example title", () => selected(0));
  await copySelected(0);
  imports.tabs[1].click();
  await expect("Solid import selects the Solid example", () => selected(1));
  await copySelected(1);
  $(".page-actions .page-copy").click();
  await expect("page Markdown keeps both imports and complete examples", () =>
    blocks.every(block => block.panels.every(panel => copied?.includes(code(panel)))) &&
    labels.every(label => copied.includes("**" + label + " import**")));
  const both = copied;
  await checkPageMarkdown();
  example.tabs[1].focus();
  for (const [pressed, index] of [["ArrowLeft", 0], ["End", 1], ["Home", 0], ["ArrowRight", 1]]) {
    key(document.activeElement, pressed);
    await expect(pressed + " moves example focus and synchronizes imports", () =>
      document.activeElement === example.tabs[index] && selected(index));
  }
  // A synthetic click does not release the previous keyboard focus in WebKit.
  document.activeElement.blur();
  example.tabs[0].click();
  await expect("React example restores the React import", () => selected(0));
  copied = undefined;
  $(".page-actions .page-copy").click();
  await expect("renderer selection leaves page Markdown unchanged", () => copied === both);
  callback.focus({ preventScroll: true });
  window.scrollTo(0, y);
  await expect("return to the same callback after switching renderers", () =>
    document.activeElement === callback && location.href === url && Math.abs(scrollY - y) < 1);
}
await menu();
await expect("current API in view", () => {
  const bounds = $("#topics").getBoundingClientRect();
  const link = $("#topics a[aria-current]").getBoundingClientRect();
  return link.top >= bounds.top && link.bottom <= bounds.bottom;
});
if (mobile) {
  key($("#topics"), "Escape");
  await expect("return to callback", () => !$(".nav-drawer"));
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
await expect("preview", () => $(".preview[data-open] img")?.naturalWidth > 0);
$(".preview .zoom").click();
await expect("show screenshot at actual size", () => $(".preview .zoom[aria-pressed=true]") && $(".preview-picture.actual-size"));
$(".preview .close").click();
await expect("close preview", () => !$(".dialog[data-open]"));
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
await expect("open nested details", () => document.activeElement?.closest(".members[data-open]") && document.activeElement.getClientRects().length && fits());
await expect("appearance survives navigation", systemAppearance);
await search("keep folders open", "/mail#keep-folders-open", "#keep-folders-open", "keep-folders-open");

async function openPage(path) {
  await menu();
  const link = $('#topics a[href="' + (offline ? "#" : "/") + path + '"]');
  link.scrollIntoView({ block: "nearest" });
  link.click();
  await expect("open " + path, () => $("article")?.id === path && !$(".nav-drawer"));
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
const select = $(".app-filters [data-filter=renderers]");
select.focus();
key(select, "ArrowDown");
await expect("renderer filter open", () => $(".app-filter-popup[data-open] [role=option]") &&
  document.activeElement?.closest(".app-filter-popup"));
key(document.activeElement, "End");
await expect("highlight Solid", () => document.activeElement?.dataset.value === "Solid");
key(document.activeElement, "Enter");
await expect("apply Solid filter", () => select.getAttribute("aria-expanded") === "false" &&
  document.activeElement === select && document.querySelectorAll(".app-gallery a").length === 2);
$(".app-count button").click();
await expect("reset renderer filter", () => document.querySelectorAll(".app-gallery a").length === 13);
$(".brand").focus();
await expect("focus home link", () => document.activeElement === $(".brand"));
$(".brand").click();
await expect("return to Quick start", () => $("article")?.id === "quickstart" && fits());
return checks;
