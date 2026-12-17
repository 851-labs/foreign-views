import { Drawer } from "@base-ui/react/drawer";
import { useMediaQuery } from "@base-ui/react/unstable-use-media-query";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useHydrated } from "./useHydrated";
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
import { PageActions, usePageActions } from "./PageActions";

interface ManualProps {
  guide: string;
  hash: string;
  media: (file: string) => string;
  href: (id: string) => string;
  navigate: (id: string, replace?: boolean) => void;
  offline?: boolean;
  children: ReactNode;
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

export function Manual({ guide, hash, media, href, navigate, offline, children }: ManualProps) {
  const ready = useHydrated();
  const [open, setOpen] = useState(false);
  const mobile = useMediaQuery("(max-width: 900px)", {});
  const navigating = useRef(false);
  const [picture, setPicture] = useState<Picture>();
  const [renderer, setRenderer] = useState("appkit");
  const selected = useRef<string | null>(null);
  const previous = useRef(guide);
  const headings = pages.get(guide)!.headings;
  const actions = usePageActions(guide);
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
    // Wait for the static disclosures to be replaced before focusing a member.
    if (!ready) return;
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
  }, [guide, hash, ready]);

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

  const topics = <>
    <Sidebar catalog={pages} current={guide} close={enterGuide} />
    <footer className="rail-footer">
      <a href="https://github.com/851-labs/foreign-views" className="github" aria-label="Foreign Views on GitHub">
        <Icon name="github" />GitHub<Icon name="external" />
      </a>
    </footer>
  </>;
  return <div className={ready ? "enhanced" : "static-reader"}>
    <a className="skip" href="#main" onClick={event => {
      event.preventDefault();
      setOpen(false);
      document.getElementById("main")?.focus();
      window.scrollTo(0, 0);
    }}>Skip to content</a>
    <div className="workspace">
      <aside className="rail" aria-label="Documentation sidebar">
        <header className="masthead">
          {!ready && <a className="icon-button menu" href="#topics" aria-label="Documentation menu"><Icon name="menu" /></a>}
          {mobile && <Drawer.Root open={open} swipeDirection="left" onOpenChange={next => {
            navigating.current = false;
            setOpen(next);
          }}>
            <Drawer.Trigger className="icon-button menu" aria-label="Open navigation"><Icon name="menu" /></Drawer.Trigger>
            <Drawer.Portal>
              <Drawer.Backdrop className="scrim" />
              <Drawer.Viewport className="drawer-viewport">
                <Drawer.Popup className="nav-drawer"
                  initialFocus={() => document.querySelector("#topics a[aria-current]")}
                  finalFocus={() => !navigating.current}>
                  <div className="drawer-header">
                    <Drawer.Close className="icon-button" aria-label="Close navigation"><Icon name="close" /></Drawer.Close>
                    <Drawer.Title render={<strong />}>Foreign Views</Drawer.Title>
                  </div>
                  {topics}
                </Drawer.Popup>
              </Drawer.Viewport>
            </Drawer.Portal>
          </Drawer.Root>}
          <GuideLink className="brand" id={home} aria-label="Foreign Views docs home" onClick={enterGuide}>
            <img src={media("fold-rounded-64.png")} width="32" height="32" alt="" />
            Foreign Views
          </GuideLink>
          <Search href={href} navigate={openResult}
            onOpen={() => { setOpen(false); setPicture(undefined); }} />
        </header>
        {!mobile && topics}
      </aside>
      <main id="main" tabIndex={-1}>
        <PageActions key={guide} guide={guide} view={view} copy={actions.copy} copied={actions.copied} />
        <Renderer value={{ current: renderer, select }}>
          <Media value={media}>
            <Enlarge value={setPicture}>{children}</Enlarge>
          </Media>
        </Renderer>
        <Pager guide={guide} />
      </main>
      <Outline hash={hash} headings={headings} key={guide} guide={guide} view={view} />
    </div>
    {actions.dialog}
    <Preview picture={picture} onClose={() => setPicture(undefined)} />
  </div>;
}
