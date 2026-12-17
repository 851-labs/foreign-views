import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyEvent } from "react";
import { loadSearch, ranked, type Section } from "../search";
import { Icon } from "./Icon";

interface SearchProps {
  onOpen: () => void;
  href: (id: string) => string;
  navigate: (id: string) => void;
}

export function Search({ onOpen, href, navigate }: SearchProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const selected = useRef<HTMLAnchorElement>(null);
  const [index, setIndex] = useState<Section[] | "loading" | "failed">();
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const matches = useMemo(() => Array.isArray(index) ? ranked(index, query).slice(0, 50) : [], [index, query]);

  useEffect(() => {
    if (index !== "loading") return;
    let cancelled = false;
    loadSearch().then(
      sections => { if (!cancelled) setIndex(sections); },
      () => { if (!cancelled) setIndex("failed"); },
    );
    return () => { cancelled = true; };
  }, [index]);

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k" || event.isComposing) return;
      event.preventDefault();
      if (event.repeat) return;
      if (dialog.current?.open) dialog.current.close();
      else trigger.current?.click();
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);

  useEffect(() => {
    selected.current?.scrollIntoView({ block: "nearest" });
  }, [matches, cursor]);

  function open() {
    onOpen();
    if (!Array.isArray(index)) setIndex("loading");
    setQuery("");
    setCursor(0);
    dialog.current?.showModal();
    input.current?.focus();
  }

  function choose(section: Section) {
    dialog.current?.close();
    navigate(section.id);
  }

  function handleKey(event: ReactKeyEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      event.preventDefault();
      dialog.current?.close();
    } else if (event.key === "Enter" && matches[cursor]) {
      event.preventDefault();
      choose(matches[cursor]);
    } else if (matches.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      setCursor(i => (i + delta + matches.length) % matches.length);
    }
  }

  return <>
    <button type="button" className="search-open" ref={trigger} aria-label="Search docs" aria-haspopup="dialog"
      aria-keyshortcuts="Meta+K Control+K" onClick={open}>
      <Icon name="search" /><span>Search docs</span><kbd>⌘ K</kbd>
    </button>
    <dialog ref={dialog} aria-label="Search documentation"
      onClose={event => { if (!event.currentTarget.open && index === "loading") setIndex(undefined); }}
      onClick={event => {
        if (event.target !== event.currentTarget) return;
        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
          event.currentTarget.close();
        }
      }}>
      <div className="query">
        <Icon name="search" />
        <input ref={input} type="search" aria-label="Search docs" placeholder="Search guides, controls and APIs"
          autoComplete="off" spellCheck={false} role="combobox" aria-controls="matches"
          aria-autocomplete="list" aria-expanded={!!matches.length}
          aria-activedescendant={matches[cursor] ? "match-" + cursor : undefined}
          value={query} onChange={event => { setQuery(event.target.value); setCursor(0); }} onKeyDown={handleKey} />
        <button type="button" className="icon-button" aria-label="Close search" onClick={() => dialog.current?.close()}>
          <Icon name="close" />
        </button>
      </div>
      <div id="matches" className="results" role="listbox" aria-label="Search results" hidden={!matches.length}>
        {matches.map((section, i) =>
          <a key={section.id} ref={cursor === i ? selected : undefined} href={href(section.id)}
            id={"match-" + i} role="option" tabIndex={-1} aria-selected={cursor === i}
            onPointerMove={() => setCursor(i)} onClick={event => {
              if (event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
              event.preventDefault();
              choose(section);
            }}>
            {section.title}{section.category && <span>{section.category}</span>}
          </a>
        )}
      </div>
      <p className="empty" role="status" hidden={!!matches.length}>
        {index === "failed" ? "Couldn't load the search index. Close and reopen search to retry."
          : Array.isArray(index) ? "No matches. Try a component name or a shorter phrase."
          : "Loading search…"}
      </p>
      <div className="search-help">Use the arrow keys to browse, Return to open, or Esc to close.</div>
    </dialog>
  </>;
}
