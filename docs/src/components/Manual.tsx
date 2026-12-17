import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { guides } from "../guides";
import { owner, pages } from "../navigation";
import { fragmentOf, home } from "../site";
import { memberId } from "../reference/model";
import { Renderer } from "./Examples";
import { GuideLink, scrollToAnchor } from "./GuideLink";
import { Icon } from "./Icon";
import { Outline } from "./Outline";
import { Enlarge, Media, Preview, type Picture } from "./Screenshot";
import { Search } from "./Search";
import { Sidebar } from "./Sidebar";

interface ManualProps {
  guide: string;
  hash: string;
  media: (file: string) => string;
  href: (id: string) => string;
  navigate: (id: string, replace?: boolean) => void;
  children: ReactNode;
}

function ThemeButton() {
  const [light, setLight] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem("foreign-views-theme") === "light") {
        setLight(true);
        document.documentElement.dataset.theme = "light";
      }
    } catch { /* Storage can be disabled for file URLs. */ }
  }, []);
  function toggle() {
    const mode = light ? "dark" : "light";
    setLight(!light);
    document.documentElement.dataset.theme = mode;
    try { localStorage.setItem("foreign-views-theme", mode); } catch {}
  }
  return <button type="button" className="icon-button theme" onClick={toggle}
    aria-label={light ? "Switch to dark mode" : "Switch to light mode"}>
    <Icon name={light ? "moon" : "sun"} />
  </button>;
}

function Pager({ guide }: { guide: string }) {
  const page = pages.get(guide)!;
  const siblings = page.path.startsWith("api/") ? [...pages.values()].filter(p => p.group === page.group) : guides;
  const i = siblings.findIndex(entry => entry.id === guide);
  if (i === -1 || page.group === "Reference") return null;
  const previous = siblings[i - 1], next = siblings[i + 1];
  return <nav className="pager" aria-label="Adjacent guides">
    {previous && <GuideLink id={previous.id} className="previous"><small>Previous</small>{previous.title}</GuideLink>}
    {next && <GuideLink id={next.id} className="next"><small>Next</small>{next.title}</GuideLink>}
  </nav>;
}

export function Manual({ guide, hash, media, href, navigate, children }: ManualProps) {
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => setReady(true), []);
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  const preview = useRef<HTMLDialogElement>(null);
  const [picture, setPicture] = useState<Picture>();
  const [renderer, setRenderer] = useState("appkit");
  const selected = useRef<string | null>(null);
  const previous = useRef(guide);
  const headings = pages.get(guide)!.headings;

  function enterGuide() {
    setOpen(false);
    if (open) window.setTimeout(() => document.getElementById("main")?.focus({ preventScroll: true }));
  }

  function closeMenu() {
    setOpen(false);
    menu.current?.focus();
  }

  useEffect(() => {
    const mobile = matchMedia("(max-width: 900px)");
    const reset = () => setOpen(false);
    mobile.addEventListener("change", reset);
    return () => mobile.removeEventListener("change", reset);
  }, []);

  useLayoutEffect(() => {
    if (picture) preview.current?.showModal();
  }, [picture]);

  useLayoutEffect(() => {
    setOpen(false);
    if (previous.current !== guide) {
      previous.current = guide;
      if (!hash) document.getElementById("main")?.focus({ preventScroll: true });
    }
    if (!hash || owner(hash) !== guide) return;
    const target = document.getElementById(fragmentOf(hash));
    const section = target?.parentElement?.dataset.section;
    if (section) setRenderer(hash.split("-").at(-1)!);
    // A local tab click updates its share URL without moving the page.
    if (selected.current === hash) {
      selected.current = null;
      return;
    }
    // Wait for the selected example to commit, even in a background tab.
    const timer = window.setTimeout(() => scrollToAnchor(hash));
    return () => window.clearTimeout(timer);
  }, [guide, hash]);

  function openResult(id: string) {
    if (id === (hash || guide)) scrollToAnchor(id);
    else navigate(id);
  }

  function select(anchor: string) {
    const id = guide.startsWith("api-") ? memberId(guide, anchor) : anchor;
    if (id === hash) return;
    selected.current = id;
    navigate(id, true);
  }

  return <div className={!ready ? "static-reader" : open ? "enhanced nav-open" : "enhanced"}
    onKeyDown={event => { if (open && event.key === "Escape") closeMenu(); }}>
    <a className="skip" href="#main" onClick={event => {
      event.preventDefault();
      setOpen(false);
      document.getElementById("main")?.focus();
      window.scrollTo(0, 0);
    }}>Skip to content</a>
    <header>
      <div className="toolbar">
        {!ready && <a className="icon-button menu" href="#topics" aria-label="Documentation menu"><Icon name="menu" /></a>}
        <button type="button" className="icon-button menu" ref={menu} aria-controls="topics"
          aria-expanded={open} aria-label={open ? "Close navigation" : "Open navigation"} onClick={() => setOpen(!open)}>
          <Icon name={open ? "close" : "menu"} />
        </button>
        <GuideLink className="brand" id={home} aria-label="Foreign Views docs home" onClick={enterGuide}>
          <img src={media("fold-rounded-64.png")} width="32" height="32" alt="" />Foreign Views<span>Docs</span>
        </GuideLink>
        <div className="resources">
          <nav aria-label="Sections" className="sections">
            <GuideLink id="overview" aria-current={!guide.startsWith("api") && guide !== "apps" ? "true" : undefined} onClick={enterGuide}>Guides</GuideLink>
            <GuideLink id="api" aria-current={guide.startsWith("api") ? "true" : undefined} onClick={enterGuide}>API reference</GuideLink>
            <GuideLink id="apps" aria-current={guide === "apps" ? "true" : undefined} onClick={enterGuide}>Apps</GuideLink>
          </nav>
          <Search href={href} navigate={openResult}
            onOpen={() => { setOpen(false); preview.current?.close(); }} />
        </div>
        <div className="utilities">
          <a href="https://github.com/851-labs/foreign-views" className="github" aria-label="Foreign Views on GitHub">
            <Icon name="github" /><span>GitHub</span>
          </a>
          <ThemeButton />
        </div>
      </div>
    </header>

    <div className="workspace">
      <Sidebar catalog={pages} current={guide} open={open} close={enterGuide} />
      <button type="button" hidden={!open} className="scrim" aria-label="Dismiss navigation" tabIndex={-1} onClick={closeMenu} />
      <main id="main" tabIndex={-1} inert={open}>
        <Renderer value={{ current: renderer, select }}>
          <Media value={media}>
            <Enlarge value={setPicture}>{children}</Enlarge>
          </Media>
        </Renderer>
        <Pager guide={guide} />
      </main>
      <Outline headings={headings} key={guide} />
    </div>
    <Preview dialog={preview} picture={picture} onClose={() => setPicture(undefined)} />
  </div>;
}
