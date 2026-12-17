import { Autocomplete } from "@base-ui/react/autocomplete";
import { Dialog } from "@base-ui/react/dialog";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { sectionFor } from "../guides";
import { owner, pages } from "../navigation";
import { groupFor } from "../reference/groups";
import { loadSearch, ranked, type Section } from "../search";
import { Icon } from "./Icon";
import { searchDialog } from "./SearchTrigger";

interface SearchProps {
  onOpen: () => void;
  href: (id: string) => string;
  navigate: (id: string) => void;
}

function resultContext({ id, category }: Section) {
  const page = pages.get(owner(id)!)!;
  switch (sectionFor(page.id)) {
    case "Guides": return "Guide · " + (category || page.group);
    case "Examples": return category ? "Example · " + category : "Example directory";
    case "Reference":
      if (!category) return "Reference";
      if (id === page.id) return "Reference · " + groupFor(page.group).title;
      // Nested package members can share a parent name (e.g. React and Solid ListProps).
      if (id.startsWith("api-packages-") && category !== page.title) {
        return `Reference · ${page.title} › ${category}`;
      }
      return "Reference · " + category;
  }
}

export function Search({ onOpen, href, navigate }: SearchProps) {
  const input = useRef<HTMLInputElement>(null);
  const destination = useRef<string | null>(null);
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState<Section[] | "loading" | "failed">();
  const [query, setQuery] = useState("");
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

  function changeOpen(next: boolean, details?: Dialog.Root.ChangeEventDetails) {
    if (next) {
      onOpen();
      destination.current = null;
      setQuery(details?.trigger?.getAttribute("data-search-query") ?? "");
      if (!Array.isArray(index)) setIndex("loading");
    } else if (index === "loading") {
      setIndex(undefined);
    }
    setOpen(next);
  }

  const toggle = useEffectEvent((slash: boolean) => {
    if (slash && open) input.current?.focus();
    else changeOpen(!open);
  });
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.isComposing || event.defaultPrevented || event.altKey) return;
      const command = event.metaKey || event.ctrlKey;
      const slash = !command && event.key === "/";
      if (!slash && !(command && event.key.toLowerCase() === "k")) return;
      if (slash && event.target instanceof HTMLElement &&
        (event.target.isContentEditable || event.target.closest("input, textarea, select, [role=textbox]"))) return;
      event.preventDefault();
      if (!event.repeat) toggle(slash);
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);

  // Let the destination receive focus once the modal releases the page.
  return <Dialog.Root handle={searchDialog} open={open} onOpenChange={changeOpen} onOpenChangeComplete={visible => {
    if (!visible && destination.current) navigate(destination.current);
  }}>
    <Dialog.Trigger className="search-open" aria-label="Search docs" aria-keyshortcuts="/ Meta+K Control+K">
      <Icon name="search" /><span>Search docs</span><kbd>/</kbd>
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Backdrop className="dialog-backdrop" />
      <Dialog.Popup className="dialog search-window" aria-label="Search documentation"
        initialFocus={input} finalFocus={() => !destination.current}>
        <Autocomplete.Root inline open autoHighlight="always" keepHighlight id="match"
          items={matches} filter={null} itemToStringValue={section => section.title}
          value={query} onValueChange={setQuery}>
          <Autocomplete.InputGroup className="query">
            <Icon name="search" />
            <Autocomplete.Input ref={input} type="search" aria-label="Search docs"
              placeholder="Search guides, APIs and examples" autoComplete="off" spellCheck={false}
              onKeyDown={event => {
                // Return can commit an IME candidate while a result is highlighted.
                if (event.nativeEvent.isComposing) event.preventBaseUIHandler();
              }} />
            <Dialog.Close className="icon-button" aria-label="Close search">
              <Icon name="close" />
            </Dialog.Close>
          </Autocomplete.InputGroup>
          <Autocomplete.List className="results" aria-label="Search results" hidden={!matches.length}>
            {(section: Section, i) =>
              <Autocomplete.Item key={section.id} index={i} value={section} tabIndex={-1}
                render={<a href={href(section.id)} />} onClick={event => {
                  // A result is a link, so don't replace the query with its title.
                  event.preventBaseUIHandler();
                  if (event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                  event.preventDefault();
                  destination.current = section.id;
                  setOpen(false);
                }}>
                {section.title}<span>{resultContext(section)}</span>
              </Autocomplete.Item>
            }
          </Autocomplete.List>
          <Autocomplete.Status className="empty" hidden={!!matches.length}>
            {index === "failed" ? "Couldn't load the search index. Close and reopen search to retry."
              : Array.isArray(index) ? "No matches. Try a component name or a shorter phrase."
              : "Loading search…"}
          </Autocomplete.Status>
        </Autocomplete.Root>
        <Dialog.Description className="search-help" render={<div />}>
          Use the arrow keys to browse, Return to open, or Esc to close.
        </Dialog.Description>
      </Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root>;
}
