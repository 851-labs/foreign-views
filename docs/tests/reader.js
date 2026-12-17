// WKWebView runs this as the body of an async function in a fresh page.
const $ = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const visible = el => !!el?.getClientRects().length;
const offline = location.protocol === "file:";
const mobile = innerWidth <= 700;
const compact = innerWidth <= 1130;
const outline = compact ? ".more-tools" : ".outline";
const href = (web, file) => offline ? "#" + file : web;
const link = (scope, web, file) => $(scope + ' a[href="' + href(web, file) + '"]');
const inSection = name => $("nav.sections a[aria-current=location]")?.textContent.trim() === name;
const onPage = id => $("article")?.id === id && !$(".nav-drawer");
let checks = 0;
async function expect(description, test) {
  const deadline = performance.now() + 10000;
  while (!test()) {
    if (performance.now() > deadline) throw Error(description + " failed at " + location.href +
      ", focus " + (document.activeElement?.id || document.activeElement?.tagName) + ", y " + scrollY);
    await new Promise(requestAnimationFrame);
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
  const target = href(web, file);
  type(input, term);
  await expect("first result for " + term, () => $("#match-0")?.getAttribute("href") === target);
  if (term === "WebView") {
    await expect("WebView and Web content are separate destinations", () =>
      $("#match-0 span")?.textContent === "Reference · Components" &&
      $("#match-1")?.getAttribute("href") === href("/webview", "webview") &&
      $("#match-1 span")?.textContent === "Guide · Build interfaces");
  }
  if ($("#match-1")) {
    key(input, "ArrowDown");
    await expect("select second", () => $("#match-1")?.hasAttribute("data-highlighted"));
    key(input, "ArrowUp");
    await expect("select first", () => $("#match-0")?.hasAttribute("data-highlighted"));
  }
  key(input, "Enter");
  await expect("open " + term, () => !$(".dialog[data-open]") && location.href.endsWith(target)
    && (focus ? document.activeElement?.id === focus : onPage(file) && document.activeElement?.closest("main")));
}
async function menu() {
  if (mobile) {
    $("button.menu").focus();
    $("button.menu").click();
    await expect("Browse drawer focus", () => document.activeElement?.closest(".nav-drawer #topics"));
  }
}
async function closeMenu() {
  if (mobile) {
    key(document.activeElement, "Escape");
    await expect("Escape returns focus to Browse", () => !$(".nav-drawer") && document.activeElement === $("button.menu"));
  }
}
async function openLink(scope, web, file, page = file) {
  const target = href(web, file);
  await expect("link to " + target + " from " + scope, () => visible(link(scope, web, file)));
  link(scope, web, file).click();
  await expect("open " + target, () => location.href.endsWith(target) && onPage(page) && fits());
}
const fits = () => document.documentElement.scrollWidth === innerWidth;
function staticTopics(section, count) {
  const groups = all("#topics .topic-group");
  return $("#topics")?.getAttribute("aria-label") === section && groups.length === count &&
    !$("#topics :is(button, details, summary, [aria-expanded], .topic-toggle, h2 svg)") &&
    groups.every(group => visible(group.querySelector(":scope > h2")) &&
      visible(group.querySelector(".topic-children > a"))) && all("#topics a").every(visible);
}
function selectedTopic(web, file) {
  const current = link("#topics", web, file);
  if (!visible(current) || current.getAttribute("aria-current") !== "page" ||
      all("#topics a[aria-current]").length !== 1) return false;
  const bounds = $("#topics").getBoundingClientRect(), rect = current.getBoundingClientRect();
  return rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1;
}
if (noScript) {
  const examples = location.pathname === "/apps";
  await expect("static sidebar without hydration", () => $(".static-reader") &&
    staticTopics(examples ? "Examples" : "Guides", examples ? 4 : 6));
  await expect("directly accessible links", () => examples
    ? visible(link("#topics", "/apps#swatchbook")) : visible(link("#topics", "/shipping")));
  return checks;
}
await expect("interactive home", () => $(".enhanced") && fits());
await document.fonts.ready;
await expect("bundled typeface", () => [...document.fonts].some(font =>
  font.family.includes("Inter") && font.status === "loaded"));
await expect("Foreign Views home link", () => {
  const brand = $(".brand");
  return brand.textContent.trim() === "Foreign Views" && $(".brand img")?.naturalWidth > 0 &&
    visible(brand) &&
    brand.getAttribute("href") === (offline ? "#quickstart" : "/");
});
await expect("smooth text and matching icons", () =>
  getComputedStyle(document.body).webkitFontSmoothing === "antialiased" &&
  $(".snippet.shell .filename > .tabler-icon-terminal") &&
  [".page-actions .page-copy", ".snippet.shell .copy", ".snippet-tabs .copy"].every(selector =>
    $(selector + " .tabler-icon-copy")?.getAttribute("aria-hidden") === "true"));
await expect("lighter headings with regular body text", () =>
  Number(getComputedStyle($("article h1")).fontWeight) >= 600 &&
  Number(getComputedStyle($("article h1")).fontWeight) <= 650 &&
  getComputedStyle($("article p")).fontWeight === "400");
if (!mobile) await expect("compact navigation", () =>
  (compact ? ["#topics a"] : ["#topics a", ".outline nav a"]).every(selector => {
    const link = $(selector);
    return getComputedStyle(link).fontSize === "13px" && link.offsetHeight === 28;
  }));
await expect("three persistent sections", () => inSection("Guides") &&
  all("nav.sections a").every(visible) && all("nav.sections a").map(a => a.textContent.trim()).join() === "Guides,Reference,Examples");
await menu();
await expect("static guide groups with a single current lesson", () => staticTopics("Guides", 6) &&
  selectedTopic("/", "quickstart") && visible(link("#topics", "/shipping", "shipping")));
if (mobile) await expect("roomy navigation on phones", () => $("#topics a").offsetHeight >= 40);
await closeMenu();

let copied;
Object.defineProperty(navigator, "clipboard", { value: { writeText: async text => { copied = text; } } });
$(".page-actions .page-copy").click();
await expect("copy page as Markdown with every starter", () => copied?.includes("# Your first app")
  && ["appkit", "react", "solid"].every(id => copied.includes("bun run create-app ../MyCounter --" + id))
  && !copied.includes("Copy page"));
async function pageTools() {
  $(".page-tools-trigger").focus({ preventScroll: true });
  $(".page-tools-trigger").click();
  await expect("page tools open", () => $(".more-tools[data-open] .view-markdown"));
}
const toolsClosed = () => $(".page-tools-trigger").getAttribute("aria-expanded") === "false";
if (compact) {
  await pageTools();
  await expect("On this page opens separately from Browse", () => !$(".nav-drawer") &&
    visible(link(".more-tools", "/#new-project", "new-project")));
  key(document.activeElement, "Escape");
  await expect("Escape returns focus to On this page", () => toolsClosed() &&
    document.activeElement === $(".page-tools-trigger"));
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
const codeBackground = () => dark.matches ? "rgb(26, 26, 28)" : "rgb(255, 255, 255)";
const systemAppearance = () => !$(".theme, [aria-label='Appearance'], [data-theme]") &&
  background(document.body) === (dark.matches ? "rgb(23, 23, 24)" : "rgb(255, 255, 255)");
await expect("follow system appearance", systemAppearance);
await expect("code follows system appearance", () =>
  all(".snippet pre").every(pre => background(pre) === codeBackground()));
// Follow the same five discovery paths in the hosted site and the single HTML file.
await search("create app", "/#new-project", "new-project", "new-project");
const sourceName = () => all(".counter-exercise code").find(visible)?.textContent;
await expect("starter tabs", () => ["appkit", "react", "solid"].every(name =>
  visible($("#starter-" + name + "-tab"))) && $("#starter-appkit-tab").textContent === "TypeScript" &&
  sourceName() === "src/App.ts");
$("#starter-appkit-tab").focus();
key(document.activeElement, "End");
await expect("choose Solid with the keyboard", () => location.hash === "#starter-solid" &&
  document.activeElement === $("#starter-solid-tab") && visible($("#starter-solid")) &&
  $("#starter-solid pre").textContent.includes("create-app ../MyCounter --solid") &&
  !visible($("#starter-react")) && sourceName() === "src/App.tsx");
const increment = $("[data-counter-preview] button");
increment.click();
increment.click();
await expect("counter responds twice", () => $("[data-counter-preview] output")?.textContent.trim() === "2");

await openLink("nav.sections", "/api/components", "api-components");
await expect("all components visible regardless of renderer", () =>
  inSection("Reference") && all(".api-results a").length === 29);
await menu();
await expect("six reference families and package navigation", () => $("#topics[aria-label=Reference]") &&
  all("#topics > a").length === 6 && $("#topics > a[aria-current=page]")?.textContent === "Components" &&
  all("#topics .package-group a.package-name").length === 6);
await closeMenu();
async function checkProvider(name, component) {
  const pkg = name.toLowerCase();
  await expect(component + " links to both " + name + " exports", () =>
    $(".api-provider strong")?.textContent === name && all(".api-provider a.code-source").length === 2 &&
    ["react", "solid"].every(renderer => visible(link(".api-exports",
      "/api/packages/" + pkg + "/" + renderer + "#" + component,
      "api-packages-" + pkg + "-" + renderer + "--" + component))));
}
await openLink(".api-results", "/api/components/v-stack", "api-components-v-stack");
await checkProvider("SwiftUI", "VStack");
await openLink(".api-exports", "/api/packages/swiftui/solid#VStack",
  "api-packages-swiftui-solid--VStack", "api-packages-swiftui-solid");
await expect("go to the Solid export", () => document.activeElement?.id === "VStack");
await menu();
await expect("reveal the package after following an export", () =>
  visible(link("#topics .package-group", "/api/packages/swiftui/solid", "api-packages-swiftui-solid")));
await openLink("#topics", "/api/appkit", "api-appkit");
await expect("AppKit controls", () => all(".api-results a").length === 14);
window.scrollTo(0, 165);
const controlsY = scrollY;
await search("NSWindow", "/api/packages/appkit#NSWindow", "api-packages-appkit--NSWindow", "NSWindow");
await expect("NSWindow opens in the package", () => visible($("#NSWindow")) &&
  link(".breadcrumbs", "/api/packages", "api-packages")?.textContent === "Packages");
history.back();
await expect("Back restores AppKit controls and scroll", () => onPage("api-appkit") &&
  all(".api-results a").length === 14 && Math.abs(scrollY - controlsY) < 1);
type($(".api-filter input"), "table");
const visibleTitles = () => all(".api-results a strong").filter(visible).map(el => el.textContent);
await expect("narrow the restored list", () => visibleTitles().includes("NSTableView") && visibleTitles().length < 14);
const subset = visibleTitles().join();
history.forward();
await expect("Forward reopens the member", () => document.activeElement?.id === "NSWindow" && visible($("#NSWindow")));
history.back();
await expect("Back keeps the filtered list", () => onPage("api-appkit") &&
  $(".api-filter input")?.value === "table" && visibleTitles().join() === subset);
// Returning to a filtered heading keeps the filter. Explicitly choosing
// that heading again should reveal it even though the URL stays unchanged.
const tables = ["/api/appkit#section-tables-lists", "api-appkit--section-tables-lists"];
if (compact) await pageTools();
await openLink(outline, ...tables, "api-appkit");
await expect("open the tables heading", () => document.activeElement?.id === "section-tables-lists");
$(".api-filter input").focus();
type($(".api-filter input"), "table");
await expect("filter the anchored family", () => !visible($("#section-tables-lists")) && visibleTitles().join() === subset);
await openLink(".api-results", "/api/appkit/ns-table-view", "api-appkit-ns-table-view");
history.back();
await expect("Back to the tables heading", () => onPage("api-appkit") && location.href.endsWith(href(...tables)));
await new Promise(requestAnimationFrame);
await expect("Back preserves the anchored filter", () =>
  $(".api-filter input").value === "table" && !visible($("#section-tables-lists")) && visibleTitles().join() === subset);
if (compact) await pageTools();
await openLink(outline, ...tables, "api-appkit");
await expect("reselect the heading to clear the filter", () =>
  $(".api-filter input").value === "" && visibleTitles().length === 14 && visible($("#section-tables-lists")) &&
  document.activeElement?.id === "section-tables-lists");
await openLink(".breadcrumbs", "/api", "api");
await expect("API directory", () => $(".api-filter:not([hidden])") && fits());
type($(".api-filter input"), "nsbutton");
await expect("API filter", () => $(".api-results a strong")?.textContent === "NSButton");
key($(".api-filter input"), "/");
await expect("slash leaves the filter editable", () => !$(".dialog[data-open]"));
key(document, "/");
await expect("slash opens global search", () => $(".query input") === document.activeElement);
key(document.activeElement, "Escape");
await expect("close global search", () => !$(".dialog[data-open]"));
await search("WebView", "/api/components/web-view", "api-components-web-view");
await expect("Solid preference follows into the component reference", () =>
  $(".api-page [aria-label='Component import'] [aria-selected=true]")?.textContent.trim() === "Solid");

// The renderer packages and each UI package's renderer-specific imports
// have separate destinations. Only the exact entry point should be selected.
await menu();
for (const name of ["SwiftUI", "AppKit", "Metal"]) {
  const toggle = $('.package-group button[aria-label="' + name + ' entry points"]');
  await expect(name + " entry points toggle", () => visible(toggle));
  if (toggle.getAttribute("aria-expanded") !== "true") toggle.click();
  for (const renderer of ["react", "solid"]) {
    const entry = name.toLowerCase() + "/" + renderer;
    const path = "/api/packages/" + entry, id = "api-packages-" + entry.replace("/", "-");
    await openLink("#topics .package-group", path, id);
    await expect("read " + entry, () => $("article h1").textContent === "@foreign-views/" + entry &&
      inSection("Reference") && document.activeElement?.closest("main"));
    await menu();
    await expect("select only " + entry, () => all("#topics a[aria-current]").length === 1 &&
      visible(link("#topics .package-group", path, id)) &&
      link("#topics .package-group", path, id).getAttribute("aria-current") === "page");
  }
}
await openLink("#topics", "/api/packages/appkit", "api-packages-appkit");
await expect("all AppKit exports wrap in the document", () => {
  const list = $(".jump .member-list");
  const entries = all(".entry-group > .api-entry");
  return entries.length > 15 && all(".jump .member-list a").length === entries.length &&
    list.scrollHeight <= list.clientHeight + 1 && list.scrollWidth <= list.clientWidth + 1 && fits();
});
const appkit = key => ["/api/packages/appkit#" + key, "api-packages-appkit--" + key];
const outlineItem = key => link(outline + " nav", ...appkit(key));
const activeMember = key => outlineItem(key)?.getAttribute("aria-current") === "location";
const parentItem = item => item?.closest("ul[role=list]")?.parentElement.querySelector(":scope > a");
type($(".jump input"), "NSWindow.contentView");
await openLink(".jump", ...appkit("NSWindow--contentView"), "api-packages-appkit");
await expect("matching child opens its parent", () => document.activeElement?.id === "NSWindow--contentView" &&
  visible($("#NSWindow .members[data-open] #NSWindow--contentView")));
if (compact) {
  const y = scrollY;
  await pageTools();
  await expect("focus current member in popup", () => document.activeElement === outlineItem("NSWindow--contentView"));
  await new Promise(requestAnimationFrame);
  await expect("opening the outline keeps the reader in place", () =>
    activeMember("NSWindow--contentView") && scrollY === y);
}
await expect("section, symbol and member in the outline", () => {
  const section = outlineItem("section-values"), symbol = outlineItem("NSWindow");
  const child = outlineItem("NSWindow--contentView");
  return section?.dataset.level === "2" && symbol?.dataset.level === "3" && child?.dataset.level === "4" &&
    parentItem(child) === symbol && parentItem(symbol) === section && symbol.querySelector("code") &&
    activeMember("NSWindow--contentView");
});
await openLink(outline, ...appkit("NSWindow--close"), "api-packages-appkit");
await expect("nested outline navigation", () => document.activeElement?.id === "NSWindow--close" &&
  !$(".more-tools[data-open]"));
history.back();
await expect("Back preserves the filter and focuses the previous member", () =>
  document.activeElement?.id === "NSWindow--contentView" && $(".jump input").value === "NSWindow.contentView");
$("#NSWindow").scrollIntoView({ block: "start" });
if (compact) await pageTools();
await expect("outline follows reading position without rewriting the hash", () =>
  activeMember("NSWindow") && location.hash.endsWith("NSWindow--contentView"));
await openLink(outline, ...appkit("NSWindow"), "api-packages-appkit");
await expect("focus parent symbol", () => document.activeElement?.id === "NSWindow");

await search("release", "/shipping", "shipping");
await expect("verify a build first", () => $("#shipping pre")?.textContent.includes("codesign --verify"));
await openLink("#shipping", "/api/cli/project#build", "api-cli-project--build", "api-cli-project");
await expect("project build flags", () => document.activeElement?.id === "build");

const example = id => inSection("Examples") && visible($("article h1#" + id)) &&
  document.activeElement?.id === id && all("[data-example]").filter(visible).length === 1 && fits();
await openLink("nav.sections", "/shipping", "shipping");
await menu();
await expect("reveal the last guide in the sidebar", () => selectedTopic("/shipping", "shipping"));
await openLink("#topics", "/embedded", "embedded");
if (compact) await pageTools();
await openLink(outline, "/embedded#embedded-jsx", "embedded-jsx", "embedded");
await expect("open the host instructions", () => document.activeElement?.id === "embedded-jsx" && !$(".more-tools[data-open]"));
await openLink("#embedded", "/apps#swatchbook", "swatchbook", "apps");
await expect("follow the SwiftUI example", () => example("swatchbook") &&
  $("[data-example=swatchbook]").textContent.includes("Solid"));

await openLink("nav.sections", "/embedded#embedded-jsx", "embedded-jsx", "embedded");
await expect("Guides remembers the host instructions", () => document.activeElement?.id === "embedded-jsx");
await openLink("nav.sections", "/api/cli/project#build", "api-cli-project--build", "api-cli-project");
await expect("Reference remembers build flags", () => document.activeElement?.id === "build");
await openLink("nav.sections", "/apps#swatchbook", "swatchbook", "apps");
await expect("Examples remembers Swatchbook and restores focus", () => example("swatchbook"));
await menu();
await expect("Swatchbook remains selected", () => selectedTopic("/apps#swatchbook", "swatchbook"));
await closeMenu();

await search("sidebar right click", "/mail#mail-target", "mail-target", "mail-target");
await openLink("#mail-target + p", "/apps#mail", "mail", "apps");
await expect("open the Mail exercise", () => example("mail") &&
  $("[data-example=mail]").textContent.includes("Mark All as Read") &&
  visible(link("[data-example=mail]", "/api/components/sidebar-item", "api-components-sidebar-item")));
$("#run-mail-bun-tab").focus();
key(document.activeElement, "ArrowRight");
await expect("switch Mail runtimes without changing its URL", () =>
  document.activeElement === $("#run-mail-javascriptcore-tab") && location.hash === "#mail" &&
  visible($("#run-mail-javascriptcore")) && $("#run-mail-javascriptcore pre").textContent.includes("--jsc --open"));
if (compact) await pageTools();
await expect("Mail outline lists just its own steps", () =>
  all(outline + " nav a").map(a => a.hash).join() === "#mail-message,#mail-action,#mail-appkit");
await openLink(outline, "/apps#mail-action", "mail-action", "apps");
await expect("focus the Mail action", () => document.activeElement?.id === "mail-action" &&
  visible($("#mail")) && !$(".more-tools[data-open]"));
// The detached frame clock can tick before WebKit delivers the scroll.
let scrolled = false;
window.addEventListener("scroll", () => { scrolled = true; }, { once: true });
const mailY = scrollY - 56;
window.scrollTo(0, mailY);
await expect("read above the linked heading", () => scrolled && Math.abs(scrollY - mailY) < 1);
await openLink("[data-example=mail]", "/api/components/sidebar-item", "api-components-sidebar-item");
history.back();
await expect("Back restores the example step and reading position", () =>
  document.activeElement?.id === "mail-action" && visible($("#mail")) && Math.abs(scrollY - mailY) < 1);
history.back();
await expect("Back returns to the top of Mail", () => example("mail") && scrollY === 0);
await menu();
await expect("four static example groups and the current app", () => staticTopics("Examples", 4) &&
  all("#topics a").length === 13 && selectedTopic("/apps#mail", "mail"));
await openLink("#topics", "/apps#inspect-demo", "inspect-demo", "apps");
await expect("inspect another app", () => example("inspect-demo"));
history.back();
await expect("Back selects Mail", () => example("mail"));
await menu();
await expect("Back reveals Mail in the sidebar", () => selectedTopic("/apps#mail", "mail"));
await closeMenu();
history.forward();
await expect("Forward selects Inspector", () => example("inspect-demo"));
history.back();
await expect("return to Mail", () => example("mail"));
history.back();
await expect("return to the context menu guide", () => document.activeElement?.id === "mail-target");
await openLink("#mail-target + p", "/api/components/sidebar-item", "api-components-sidebar-item");
await checkProvider("AppKit", "SidebarItem");

await search("SidebarItem.onExpandedChange", "/api/components/sidebar-item#onExpandedChange",
  "api-components-sidebar-item--onExpandedChange", "onExpandedChange");
if (!offline && !compact) await expect("member links open the containing Markdown page", () =>
  $(".outline .view-markdown")?.getAttribute("href") === "/api/components/sidebar-item.md");
await expect("API signature follows system appearance", () => background($("#onExpandedChange pre")) === codeBackground());
await expect("visible callback", () => {
  const top = $("#onExpandedChange").getBoundingClientRect().top;
  return top >= $(".masthead").getBoundingClientRect().bottom - 1 && top < innerHeight
    && $("#onExpandedChange pre").textContent.includes("(expanded: boolean) => void");
});
// Switching a renderer synchronizes both snippets without moving keyboard focus.
{
  const callback = $("#onExpandedChange");
  const url = location.href, top = callback.getBoundingClientRect().top;
  const blocks = all(".api-page .snippet-tabs:not([data-section])").map(root => ({
    root,
    tabs: [...root.querySelectorAll(":scope > .filename > [role=tablist] button[role=tab]")],
    panels: [...root.querySelectorAll(":scope > [role=tabpanel]")],
    copy: root.querySelector(":scope > .filename > button.copy"),
  }));
  const labels = ["React", "Solid"];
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
      code(imports.panels[index]).includes("@foreign-views/appkit/" + labels[index].toLowerCase()) &&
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
  await expect("Solid selected in both snippets", () => selected(1));
  imports.tabs[0].click();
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
  callback.scrollIntoView({ block: "start" });
  await expect("return to the same callback after switching renderers", () =>
    document.activeElement === callback && location.href === url && Math.abs(callback.getBoundingClientRect().top - top) < 1);
}
await menu();
await expect("current API in view", () => {
  if ($("#topics a[aria-current=location]")?.textContent !== "Components" ||
    !$(".breadcrumbs").textContent.includes("Components") || $("article h1").textContent !== "SidebarItem") return false;
  const bounds = $("#topics").getBoundingClientRect();
  const link = $("#topics a[aria-current]").getBoundingClientRect();
  return link.top >= bounds.top && link.bottom <= bounds.bottom;
});
await closeMenu();
if (!compact) await expect("active event", () =>
  $(".outline a[aria-current]")?.getAttribute("href").endsWith("onExpandedChange"));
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
  && !$("#library-solid").hidden && source()?.textContent.includes("@foreign-views/appkit/solid")
  && source().textContent.includes("@foreign-views/swiftui/solid"));
source().closest(".snippet").querySelector(".copy").click();
await expect("copy complete file", () => copied === source().textContent);
history.back();
await expect("Back to member", () => document.activeElement?.id === "onExpandedChange");
await search("@foreign-views/swiftui/solid.ListProps.children", "/api/packages/swiftui/solid#ListProps--children",
  "api-packages-swiftui-solid--ListProps--children", "ListProps--children");
await expect("open nested details", () => document.activeElement?.closest(".members[data-open]") && document.activeElement.getClientRects().length && fits());
await expect("appearance survives navigation", systemAppearance);
await search("keep folders open", "/mail#keep-folders-open", "keep-folders-open", "keep-folders-open");

// Each section remembers its own last destination. A filtered gallery must
// never make a direct link to another example unreachable.
await openLink("nav.sections", "/apps#mail", "mail", "apps");
await expect("return to last example", () => example("mail"));
await openLink(".breadcrumbs", "/apps", "apps");
await expect("example app directory", () => $(".app-finder form:not([hidden])") && fits());
type($(".app-search input"), "SidebarItem");
await expect("filter to Mail", () => all(".app-gallery a").length === 1
  && $(".app-gallery a")?.getAttribute("href").endsWith("#mail"));
$(".app-count button").click();
await expect("clear filter", () => document.activeElement === $(".app-search input")
  && all(".app-gallery a").length > 1);
const select = $(".app-filters [data-filter=renderers]");
select.focus();
key(select, "ArrowDown");
await expect("renderer filter open", () => $(".app-filter-popup[data-open] [role=option]") &&
  document.activeElement?.closest(".app-filter-popup"));
key(document.activeElement, "End");
await expect("highlight Solid", () => document.activeElement?.dataset.value === "Solid");
key(document.activeElement, "Enter");
await expect("apply Solid filter", () => select.getAttribute("aria-expanded") === "false" &&
  document.activeElement === select && all(".app-gallery a").length === 2);
await menu();
await openLink("#topics", "/apps#mail", "mail", "apps");
await expect("open Mail outside the Solid filter", () => example("mail"));
history.back();
await expect("Back preserves the example filter", () => visible($(".app-count button")) && all(".app-gallery a").length === 2);
$(".app-count button").click();
await expect("reset renderer filter", () => all(".app-gallery a").length === 13);
$(".brand").focus();
await expect("focus home link", () => document.activeElement === $(".brand"));
$(".brand").click();
await expect("return to Your first app", () => $("article")?.id === "quickstart" && fits());
return checks;
