import { Drawer } from "@base-ui/react/drawer";
import { useMediaQuery } from "@base-ui/react/unstable-use-media-query";
import { useContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { owner } from "../navigation";
import { useHeadings } from "../registry";
import { fragmentOf, home, repository } from "../site";
import { memberId } from "../reference/model";
import { Renderer } from "./Examples";
import { ActiveHash, GuideLink, scrollToAnchor } from "./GuideLink";
import { Icon } from "./Icon";
import { Outline } from "./Outline";
import { PageActions, PageLinks, usePageActions } from "./PageActions";
import { Breadcrumbs, Pager, positionFor } from "./PageNavigation";
import { Reading, starts, type Section } from "./ReadingSession";
import { Enlarge, Media, Preview, type Picture } from "./Screenshot";
import { Search } from "./Search";
import { Sidebar } from "./Sidebar";
import { useHydrated } from "./useHydrated";

interface ManualProps {
  guide: string;
  hash: string;
  media: (file: string) => string;
  href: (id: string) => string;
  navigate: (id: string, replace?: boolean) => void;
  restoreY?: number;
  offline?: boolean;
  children: ReactNode;
}

function Sections({ section }: { section: Section }) {
  const { locations } = useContext(Reading);
  return <nav className="sections" aria-label="Sections">
    {(Object.keys(starts) as Section[]).map(name => {
      const active = name === section;
      return <GuideLink key={name} id={active ? starts[name] : locations[name]}
        aria-current={active ? "location" : undefined}>{name}</GuideLink>;
    })}
  </nav>;
}

export function Manual({ guide, hash, media, href, navigate, restoreY, offline, children }: ManualProps) {
  const ready = useHydrated();
  const [open, setOpen] = useState(false);
  const mobile = useMediaQuery("(max-width: 700px)", {});
  const navigating = useRef(false);
  const [picture, setPicture] = useState<Picture>();
  const selected = useRef<string | null>(null);
  const { renderer, setRenderer, toggle, remember, previous } = useContext(Reading);
  // Fragments aren't sent to the server. Hydrate the same directory markup
  // before selecting a focused example from /apps#name.
  const anchor = ready && hash && hash !== guide && owner(hash) === guide ? hash : "";
  const position = positionFor(guide, anchor);
  const { current, section, group } = position;
  const headings = useHeadings(guide, ready && current === "apps" ? [] : position.headings);
  const actions = usePageActions(guide, current);
  // A standalone HTML file has no sibling Markdown routes.
  const view = offline ? actions.view : undefined;

  function enterGuide() {
    if (open) {
      navigating.current = true;
      setOpen(false);
    }
  }

  useLayoutEffect(() => {
    if (!mobile) setOpen(false);
  }, [mobile]);

  useLayoutEffect(() => {
    if (group && section !== "Reference") toggle(group, true);
  }, [current, group, section, toggle]);

  useLayoutEffect(() => {
    if (!ready) return;
    setOpen(false);
    remember(section, anchor || guide);
    if (previous.current && previous.current !== current && !anchor) {
      document.getElementById("main")?.focus({ preventScroll: true });
    }
    previous.current = current;

    // A deep link may select a renderer or open a closed API disclosure.
    const target = anchor ? document.getElementById(fragmentOf(anchor)) : null;
    if (target?.parentElement?.dataset.section) setRenderer(anchor.split("-").at(-1)!);
    // Back may restore a filtered catalog whose original heading is hidden.
    // Keep the results intact until the reader explicitly follows that link.
    if (target?.closest("[data-filtered]")) {
      if (restoreY !== undefined) window.scrollTo(0, restoreY);
      return;
    }
    // A local tab click updates its share URL without moving the page.
    if (selected.current === anchor) {
      selected.current = null;
      return;
    }
    if (!anchor && restoreY === undefined) return;
    // Wait for the selected example to commit, even in a background tab.
    const timer = window.setTimeout(() => scrollToAnchor(anchor || guide, restoreY));
    return () => window.clearTimeout(timer);
  }, [anchor, current, guide, previous, ready, remember, restoreY, section, setRenderer]);

  function openResult(id: string) {
    if (id === (anchor || guide)) scrollToAnchor(id);
    else navigate(id);
  }

  function select(key: string) {
    const id = guide.startsWith("api-") ? memberId(guide, key) : key;
    if (id === anchor) return;
    selected.current = id;
    navigate(id, true);
  }

  const topics = <>
    <Sidebar current={current} group={group} section={section} close={enterGuide} />
    <footer className="rail-footer">
      <a href={repository} className="github" aria-label="Foreign Views on GitHub">
        <Icon name="github" />GitHub<Icon name="external" />
      </a>
    </footer>
  </>;
  const browse = <><Icon name="menu" /><span>Browse</span></>;
  return <div className={ready ? "enhanced" : "static-reader"}>
    <a className="skip" href="#main" onClick={event => {
      event.preventDefault();
      setOpen(false);
      document.getElementById("main")?.focus();
      window.scrollTo(0, 0);
    }}>Skip to content</a>
    <header className="masthead">
      <div className="masthead-inner">
        <GuideLink className="brand" id={home} aria-label="Foreign Views docs home">
          <img src={media("fold-rounded-64.png")} width="32" height="32" alt="" />
          Foreign Views
        </GuideLink>
        <Sections section={section} />
        <Search href={href} navigate={openResult}
          onOpen={() => { setOpen(false); setPicture(undefined); }} />
        {!ready && <a className="menu" href="#topics">{browse}</a>}
        {mobile && <Drawer.Root open={open} swipeDirection="left" onOpenChange={next => {
          navigating.current = false;
          setOpen(next);
        }}>
          <Drawer.Trigger className="menu" aria-label={"Browse " + section.toLowerCase()}>{browse}</Drawer.Trigger>
          <Drawer.Portal>
            <Drawer.Backdrop className="scrim" />
            <Drawer.Viewport className="drawer-viewport">
              <Drawer.Popup className="nav-drawer"
                initialFocus={() => document.querySelector("#topics [data-active][aria-expanded=false], #topics a[aria-current]")
                  ?? document.querySelector("#topics button, #topics a")}
                finalFocus={() => !navigating.current}>
                <div className="drawer-header">
                  <Drawer.Close className="icon-button" aria-label="Close navigation"><Icon name="close" /></Drawer.Close>
                  <Drawer.Title render={<strong />}>{section}</Drawer.Title>
                </div>
                {topics}
              </Drawer.Popup>
            </Drawer.Viewport>
          </Drawer.Portal>
        </Drawer.Root>}
      </div>
    </header>
    <div className="workspace">
      {!mobile && <aside className="rail" aria-label="Documentation sidebar">{topics}</aside>}
      <main id="main" tabIndex={-1}>
        <div className="page-context">
          <Breadcrumbs trail={position.trail} />
          <PageActions key={current} guide={guide} headings={headings} hash={anchor} view={view}
            copy={actions.copy} copied={actions.copied} />
        </div>
        <ActiveHash value={anchor}>
          <Renderer value={{ current: renderer, select }}>
            <Media value={media}>
              <Enlarge value={setPicture}>{children}</Enlarge>
            </Media>
          </Renderer>
        </ActiveHash>
        <Pager {...position} />
      </main>
      <aside className="outline" key={current}>
        <Outline hash={anchor} headings={headings} />
        <PageLinks guide={guide} view={view} />
      </aside>
    </div>
    {actions.dialog}
    <Preview picture={picture} onClose={() => setPicture(undefined)} />
  </div>;
}
