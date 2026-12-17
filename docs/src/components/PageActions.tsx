import { useEffect, useRef, useState } from "react";
import { pageMarkdown } from "../markdown";
import { pages, type Page } from "../navigation";
import { markdownPath, repository } from "../site";
import { GuideLink } from "./GuideLink";
import { Icon } from "./Icon";

// Route contributors to the text behind a generated page, never to generated JSON.
function sourceFor({ path, group }: Page) {
  if (!path.startsWith("api")) return "src/guides/" + path + ".tsx";
  const [, family, name, part] = path.split("/");
  if (!name || group === "Reference") return "src/reference/groups.ts";
  if (family === "swift") return "reference/swift/notes.ts";
  const base = "scripts/reference/";
  if (family === "cli") return base + "command-" + name + ".ts";
  if (family === "config") return base + "config-schema.ts";
  if (family === "appkit") return base + "appkit-content.ts";
  if (family === "components") return base + (name === "style" ? "component-fields.ts" : "component-notes.ts");
  const notes = name === "appkit" ? "appkit" : ["react", "solid"].includes(name) ? "jsx" :
    name === "core" && !["generator", "source-plugin"].includes(part) ? "core" : "native";
  return base + "notes/" + notes + ".ts";
}

export function PageLinks({ guide, view }: { guide: string; view?: () => void }) {
  const page = pages.get(guide)!;
  const label = <><Icon name="document" />View as Markdown</>;
  return <div className="page-links">
    <a href={repository + "/edit/main/docs/" + sourceFor(page)} target="_blank" rel="noreferrer">
      <Icon name="edit" />Edit on GitHub<Icon name="external" />
    </a>
    {view
      ? <button className="view-markdown" type="button" aria-haspopup="dialog" onClick={view}>{label}</button>
      : <a className="view-markdown" href={markdownPath(page.path)}>{label}</a>}
  </div>;
}

export function PageActions({ guide, view, copy, copied }: {
  guide: string; view?: () => void; copy: () => void; copied: boolean;
}) {
  const more = useRef<HTMLDetailsElement>(null);
  const headings = pages.get(guide)!.headings;
  useEffect(() => {
    function dismiss(event: PointerEvent) {
      const tools = more.current;
      if (tools?.open && event.target instanceof Node && !tools.contains(event.target)) tools.open = false;
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);
  return <div className="page-actions">
    <button type="button" className="page-copy" title="Copy page as Markdown" onClick={copy}
      aria-label={copied ? "Copied" : "Copy page as Markdown"} data-copied={copied || undefined}>
      <Icon name={copied ? "check" : "copy"} /><span role="status">{copied ? "Copied" : "Copy page"}</span>
    </button>
    <details className="more-tools" ref={more}
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}
      onKeyDown={e => {
        if (e.key === "Escape") {
          e.currentTarget.open = false;
          e.currentTarget.querySelector("summary")?.focus();
        }
      }}>
      <summary aria-label="On this page and page actions"><Icon name="more" /></summary>
      <div onClick={() => { if (more.current) more.current.open = false; }}>
        {!!headings.length && <nav aria-label="On this page">{headings.map(h =>
          <GuideLink id={h.id} key={h.id}>{h.title}</GuideLink>)}</nav>}
        <PageLinks guide={guide} view={view} />
      </div>
    </details>
  </div>;
}

export function usePageActions(guide: string) {
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const page = pages.get(guide)!;
  useEffect(() => {
    dialog.current?.close();
    setCopied(false);
  }, [guide]);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1700);
    return () => window.clearTimeout(timer);
  }, [copied]);

  function markdown() {
    return pageMarkdown(document.getElementById(guide)!, guide);
  }
  function view() {
    if (!field.current || !dialog.current) return;
    field.current.value = markdown();
    setManual(false);
    dialog.current.showModal();
    field.current.focus();
    field.current.setSelectionRange(0, 0);
    field.current.scrollTop = 0;
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(markdown());
      setCopied(true);
    } catch {
      if (!dialog.current?.open) view();
      field.current?.select();
      setManual(true);
    }
  }
  return {
    view, copy, copied,
    dialog: <dialog ref={dialog} className="markdown-window" aria-labelledby="markdown-title"
      onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      <div className="markdown-bar">
        <strong id="markdown-title">{page.title} · Markdown</strong>
        <button type="button" className="page-copy" onClick={copy}>
          <Icon name={copied ? "check" : "copy"} /><span role="status">{copied ? "Copied" : "Copy"}</span>
        </button>
        <button type="button" className="icon-button" aria-label="Close Markdown" onClick={() => dialog.current?.close()}>
          <Icon name="close" />
        </button>
      </div>
      {manual && <p role="status">Text selected. Press ⌘ C or Ctrl C to copy.</p>}
      <textarea ref={field} spellCheck={false} autoCapitalize="off" readOnly aria-label="Page Markdown" />
    </dialog>
  };
}
