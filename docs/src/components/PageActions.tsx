import { Button } from "@base-ui/react/button";
import { Dialog } from "@base-ui/react/dialog";
import { Input } from "@base-ui/react/input";
import { Popover } from "@base-ui/react/popover";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useHydrated } from "./useHydrated";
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
      ? <Button className="view-markdown" aria-haspopup="dialog" onClick={view}>{label}</Button>
      : <a className="view-markdown" href={markdownPath(page.path)}>{label}</a>}
  </div>;
}

export function PageActions({ guide, view, copy, copied }: {
  guide: string; view?: () => void; copy: () => void; copied: boolean;
}) {
  const ready = useHydrated();
  const [open, setOpen] = useState(false);
  const headings = pages.get(guide)!.headings;
  useLayoutEffect(() => {
    // A portal can outlive its trigger when the desktop outline takes over.
    const compact = matchMedia("(max-width: 1130px)");
    const close = () => setOpen(false);
    compact.addEventListener("change", close);
    return () => compact.removeEventListener("change", close);
  }, []);
  const label = "On this page and page actions";
  const links = <>
    {!!headings.length && <nav aria-label="On this page">{headings.map(h =>
      <GuideLink id={h.id} key={h.id}>{h.title}</GuideLink>)}</nav>}
    <PageLinks guide={guide} view={view} />
  </>;

  return <div className="page-actions">
    <Button className="page-copy" title="Copy page as Markdown" onClick={copy}
      aria-label={copied ? "Copied" : "Copy page as Markdown"} data-copied={copied || undefined}>
      <Icon name={copied ? "check" : "copy"} /><span role="status">{copied ? "Copied" : "Copy page"}</span>
    </Button>
    {/* Keep the outline and .md link accessible without JavaScript. */}
    {!ready ? <details className="static-tools">
      <summary className="page-tools-trigger" aria-label={label}><Icon name="more" /></summary>
      <div className="more-tools">{links}</div>
    </details> : <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className="page-tools-trigger" aria-label={label}><Icon name="more" /></Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner className="tools-position" align="end" sideOffset={8}>
          <Popover.Popup className="more-tools" aria-label={label} onClick={() => setOpen(false)}>
            {links}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>}
  </div>;
}

export function usePageActions(guide: string) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState(false);
  const [preview, setPreview] = useState<{ text: string; manual: boolean } | null>(null);
  const page = pages.get(guide)!;
  useEffect(() => {
    setPreview(null);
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
    setPreview({ text: markdown(), manual: false });
  }
  async function copy() {
    const text = preview?.text ?? markdown();
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (preview?.manual) setPreview(current => current && { ...current, manual: false });
    } catch {
      setCopied(false);
      setPreview({ text, manual: true });
      field.current?.focus();
      field.current?.select();
    }
  }
  function focusText(open: boolean) {
    const input = field.current;
    if (!input || !open) return;
    if (preview?.manual) input.select();
    else input.setSelectionRange(0, 0);
    input.scrollTop = 0;
  }
  return {
    view, copy, copied,
    dialog: <Dialog.Root open={!!preview} onOpenChange={open => { if (!open) setPreview(null); }}
      onOpenChangeComplete={focusText}>
      <Dialog.Portal>
        <Dialog.Backdrop className="dialog-backdrop" />
        <Dialog.Popup className="dialog markdown-window" initialFocus={field}>
          <div className="markdown-bar">
            <Dialog.Title render={<strong />}>{page.title} · Markdown</Dialog.Title>
            <Button className="page-copy" onClick={copy}>
              <Icon name={copied ? "check" : "copy"} /><span role="status">{copied ? "Copied" : "Copy"}</span>
            </Button>
            <Dialog.Close className="icon-button" aria-label="Close Markdown"><Icon name="close" /></Dialog.Close>
          </div>
          {preview?.manual && <Dialog.Description role="status">Text selected. Press ⌘ C or Ctrl C to copy.</Dialog.Description>}
          <Input render={<textarea />} ref={field} value={preview?.text ?? ""} readOnly
            spellCheck={false} autoCapitalize="off" aria-label="Page Markdown" />
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  };
}
