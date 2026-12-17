import { appFor } from "./apps-data";
import { href, owner, pages } from "./navigation";
import { origin, repository } from "./site";

// JSON strings are valid quoted YAML scalars, including colons and line breaks.
export function pageMarkdown(article: HTMLElement, guide: string): string {
  // The static Examples page contains every walkthrough. Copying an open
  // walkthrough should take the reader straight back to that example.
  const app = appFor(article.getAttribute("data-current-app") ?? "");
  const title = app?.name ?? pages.get(guide)!.title;
  const description = app?.description ?? pages.get(guide)!.description;
  const header = ["---", "title: " + JSON.stringify(title), "description: " + JSON.stringify(description), "---"];
  return header.join("\n") + "\n\n" + articleMarkdown(article, app?.id ?? guide);
}

// Convert both prerendered and interactive articles. textContent and childNodes include
// collapsed members and all renderer panels without revealing them in the UI.
const children = (el: Element) => Array.from(el.children);
const has = (el: Element, name: string) => el.classList.contains(name);
const text = (el: Element) => el.textContent?.trim() ?? "";
const join = (items: string[], separator = "\n\n") => items.filter(Boolean).join(separator);
const blocks = new Set("address article aside blockquote details div dl fieldset figure figcaption footer h1 h2 h3 h4 h5 h6 header hr main ol p pre section summary table ul".split(" "));
const controls = new Set("dialog form input nav noscript script select style svg template textarea".split(" "));

function skip(el: Element) {
  return controls.has(el.localName) || el.hasAttribute("data-markdown-ignore") ||
    el.getAttribute("aria-hidden") === "true" || el.getAttribute("role") === "status" ||
    has(el, "jump") || has(el, "library-controls") || has(el, "app-finder");
}

function plain(value: string) {
  return value.replace(/\s+/g, " ").replace(/[\\`*[\]<>]/g, "\\$&")
    .replace(/(?<!\w)_|_(?!\w)/g, "\\_");
}

function ticks(source: string, minimum: number) {
  let size = minimum;
  for (const match of source.matchAll(/`+/g)) size = Math.max(size, match[0].length + 1);
  return "`".repeat(size);
}

function inlineCode(value: string) {
  const fence = ticks(value, 1);
  const pad = /^`|`$|^ .* $/.test(value) ? " " : "";
  return fence + pad + value + pad + fence;
}

function url(value: string | null, base: string) {
  if (!value) return "";
  try {
    if (value.startsWith("#")) {
      const id = decodeURIComponent(value.slice(1));
      if (owner(id)) value = href(id);
    }
    const result = new URL(value, base);
    if (!["http:", "https:", "mailto:"].includes(result.protocol)) return "";
    return result.href.replaceAll("(", "%28").replaceAll(")", "%29");
  } catch { return ""; }
}

function image(el: Element, base: string) {
  const alt = el.getAttribute("alt") ?? "";
  let value = el.getAttribute("data-markdown-src") || el.getAttribute("src");
  // Offline images are embedded as data URIs and Vite hashes web filenames.
  // Use the tracked image for both when the article supplies its media path.
  if (value && /^\/?media\/[\w.-]+$/.test(value)) {
    value = repository.replace("github.com", "raw.githubusercontent.com") + "/main/docs/" + value.replace(/^\//, "");
  }
  const src = url(value, base);
  return src ? "![" + plain(alt) + "](" + src + ")" : plain(alt);
}

function language(el: Element, file: string, page: string, hint?: string) {
  const explicit = hint || el.getAttribute("data-language") ||
    el.firstElementChild?.className.match(/\blanguage-([\w+-]+)/)?.[1];
  if (explicit && /^[\w+-]+$/.test(explicit)) return explicit;
  const extension = file.match(/(?:^|\.)(tsx?|jsx?|jsonc?|swift|sh|bash|html|css|toml|yaml)\b/i)?.[1];
  if (extension) return extension.toLowerCase();
  if (page.startsWith("api-swift-")) return "swift";
  if (page.startsWith("api-cli-")) return "sh";
  if (page.startsWith("api-config-")) return "json";
  if (has(el, "signature") || file === "Import" || page.startsWith("api-appkit-")) return "ts";
  if (file === "TypeScript") return "ts";
  if (file === "React" || file === "Solid") return "tsx";
  return "";
}

function snippet(pre: Element, page: string, hint?: string, label?: string) {
  const file = pre.getAttribute("data-file") ?? "";
  const title = label && file === "Import" ? label + " import" : file;
  const caption = !title ? "" : /\.\w+\b/.test(title) ? inlineCode(title) : "**" + plain(title) + "**";
  const source = pre.textContent ?? "";
  const fence = ticks(source, 3);
  const lang = language(pre, file, page, hint);
  return join([caption, fence + lang + "\n" + source + (source.endsWith("\n") ? "" : "\n") + fence]);
}

export function articleMarkdown(article: HTMLElement, pageId: string): string {
  const base = new URL(href(pageId), origin).href;

  function inline(node: Node): string {
    if (node.nodeType === 3) return plain(node.nodeValue ?? "");
    if (node.nodeType !== 1) return "";
    const el = node as Element;
    if (skip(el)) return "";
    switch (el.localName) {
      case "br": return "  \n";
      case "img": return image(el, base);
      case "button": return children(el).filter(c => c.localName === "img").map(inline).join("");
      case "kbd": case "code": case "samp": return inlineCode(el.textContent ?? "");
    }
    const contents = Array.from(el.childNodes, inline).join("");
    const label = contents.trim();
    if (!label) return contents;
    switch (el.localName) {
      case "a": {
        const link = url(el.getAttribute("href"), base);
        return link ? "[" + label.replace(/\s*↗$/, "") + "](" + link + ")" : label;
      }
      case "strong": case "b": return "**" + label + "**";
      case "i": case "em": return "*" + label + "*";
      case "del": case "s": return "~~" + label + "~~";
      default: return contents;
    }
  }

  function table(el: Element) {
    const rows = children(el).flatMap(c => c.localName === "tr" ? [c] : children(c).filter(r => r.localName === "tr"));
    if (!rows.length) return "";
    const cells = rows.map(r => children(r).map(cell =>
      flow(cell).replaceAll("|", "\\|").replace(/\s*\n+\s*/g, "<br>")));
    const width = Math.max(...cells.map(row => row.length));
    const heading = children(rows[0]).some(c => c.localName === "th") ? cells.shift()! : [];
    const line = (values: string[]) => "| " + Array.from({ length: width }, (_, i) => values[i] ?? "").join(" | ") + " |";
    const caption = children(el).find(c => c.localName === "caption");
    return join([caption ? inline(caption) : "", [line(heading), line(Array(width).fill("---")), ...cells.map(line)].join("\n")]);
  }

  function list(el: Element) {
    const items = children(el).filter(item => item.localName === "li" && !skip(item));
    const cards = has(el, "api-results") || has(el, "families");
    let index = Number(el.getAttribute("start") ?? 1);
    return items.map(item => {
      const link = item.firstElementChild;
      if (cards && link?.localName === "a") {
        const [title, ...parts] = children(link).filter(c => text(c));
        const target = url(link.getAttribute("href"), base);
        if (title && target) return "- [" + plain(text(title).replace(/→$/, "")) + "](" + target + ") — " +
          join(parts.map(inline), " · ");
      }
      const marker = el.localName === "ol" ? index++ + ". " : "- ";
      const body = flow(item);
      return body ? marker + body.replaceAll("\n", "\n" + " ".repeat(marker.length)) : "";
    }).filter(Boolean).join("\n");
  }

  function definitions(el: Element) {
    const rows: string[] = [];
    for (const item of children(el)) {
      if (skip(item)) continue;
      if (item.localName === "dt") rows.push("- **" + inline(item).trim() + "**");
      else if (item.localName === "dd" && rows.length) rows[rows.length - 1] += " — " + flow(item).replaceAll("\n", "\n  ");
    }
    return rows.join("\n");
  }

  interface Context { language?: string; label?: string; parent?: string }

  function block(el: Element, context: Context): string {
    const tag = el.localName;
    if (skip(el)) return "";
    if (/^h[1-6]$/.test(tag)) {
      const heading = "#".repeat(Number(tag[1])) + " " + inline(el).trim();
      return tag === "h1" ? heading + "\n\n<" + base + ">" : heading;
    }
    switch (tag) {
      case "ol": case "ul": return list(el);
      case "dl": return definitions(el);
      case "table": return table(el);
      case "pre": return snippet(el, pageId, context.language, context.label);
      case "summary": return "**" + inline(el).trim() + "**";
      case "hr": return "---";
      case "blockquote": return "> " + flow(el).replaceAll("\n", "\n> ");
    }
    if (has(el, "disclosure-heading")) return "**" + plain(text(el)) + "**";
    if (has(el, "snippet")) {
      const pre = children(el).find(c => c.localName === "pre");
      return pre ? snippet(pre, pageId, has(el, "shell") ? "sh" : context.language, context.label) : "";
    }
    if (has(el, "snippet-tabs") && el.hasAttribute("data-section")) {
      return join(children(el).filter(c => c.getAttribute("role") === "tabpanel").map(panel => {
        const label = panel.getAttribute("data-markdown-label");
        return join([label ? "### " + plain(label) : "", flow(panel)]);
      }));
    }
    if (has(el, "library-frame")) {
      const step = el.getAttribute("aria-label");
      return join([step ? "**" + plain(step) + "**" : "", flow(el)]);
    }
    if (has(el, "context") || has(el, "actions") || has(el, "app-links")) {
      return join(children(el).map(item => inline(item).trim()), " · ");
    }
    if (has(el, "entry-title")) {
      const [title, ...meta] = children(el);
      const qualified = (context.parent && title.localName === "h4" ? context.parent + "." : "") + text(title);
      const level = title.localName === "h4" ? "#### " : "### ";
      return join([level + plain(qualified), join(meta.map(inline), " · ")]);
    }
    if (has(el, "api-entry") && !has(el, "nested")) {
      const heading = el.firstElementChild?.firstElementChild;
      if (heading) return flow(el, { parent: text(heading) });
    }
    const language = el.getAttribute("data-language") ?? context.language;
    const label = el.getAttribute("data-markdown-label") ?? context.label;
    return flow(el, { ...context, language, label });
  }

  // Join blocks explicitly. A global whitespace cleanup would also change
  // indentation, blank lines and trailing spaces inside examples.
  function flow(el: Element, context: Context = {}): string {
    const parts: string[] = [];
    let line = "";
    function flush() {
      if (line.trim()) parts.push(line.trim().replace(/^([-+#>])(?= )/, "\\$1").replace(/^(\d+)\. /, "$1\\. "));
      line = "";
    }
    for (const node of el.childNodes) {
      if (node.nodeType === 1 && blocks.has((node as Element).localName)) {
        flush();
        parts.push(block(node as Element, context));
      } else line += inline(node);
    }
    flush();
    return join(parts);
  }

  return flow(article) + "\n";
}
