import { Fragment, useLayoutEffect, useRef } from "react";
import { guides } from "../guides";
import type { Page } from "../navigation";
import { directory, groups } from "../reference/groups";
import { GuideLink } from "./GuideLink";

const featured = ["Button", "Toggle", "Slider", "Menu", "Text", "TextField", "Image", "ScrollView"];

export function Sidebar({ current, open = false, close, catalog }: {
  current?: string; open?: boolean; close?: () => void; catalog?: Map<string, Page>;
}) {
  const nav = useRef<HTMLElement>(null);
  const page = current && catalog?.get(current);
  const family = page && groups.find(g => g.id === current || g.group === page.group);
  useLayoutEffect(() => {
    const list = nav.current;
    const link = list?.querySelector<HTMLAnchorElement>("a[aria-current=page]");
    if (!link || !list) return;
    if (open) link.focus({ preventScroll: true });
    const reveal = () => {
      if (!list.clientHeight) return;
      const { top, bottom } = link.getBoundingClientRect();
      const bounds = list.getBoundingClientRect();
      if (top < bounds.top || bottom > bounds.bottom) {
        list.scrollTop += (top + bottom - bounds.top - bounds.bottom) / 2;
      }
    };
    reveal();
    // Search appears after hydration, reducing the available height on deep links.
    const observer = new ResizeObserver(reveal);
    observer.observe(list);
    return () => observer.disconnect();
  }, [current, open]);

  function item({ id, title }: { id: string; title: string }) {
    return <GuideLink key={id} id={id} aria-current={current === id ? "page" : undefined} onClick={close}>
      {title.replace("@foreign-views/", "")}
    </GuideLink>;
  }
  const api = catalog ? [...catalog.values()].filter(p => p.path.startsWith("api/")) : [];
  const components = api.filter(p => p.group === "Components").sort((a, b) => {
    const rank = (p: Page) => featured.includes(p.title) ? featured.indexOf(p.title) : featured.length;
    return rank(a) - rank(b);
  });
  const sections = new Map<string, typeof guides>();
  for (const g of guides) {
    if (!sections.has(g.group)) sections.set(g.group, []);
    sections.get(g.group)!.push(g);
  }

  return <nav ref={nav} id="topics" aria-label="Documentation">
    {[...sections].map(([group, list]) => <Fragment key={group}>
      <h2>{group}</h2>
      {list.map(item)}
      {group === "Getting started" && catalog && item(directory)}
      {group === "Guides" && catalog && <>
        <h2>Components</h2>
        {(family && family.group === "Components" ? components : components.slice(0, featured.length)).map(item)}
        {item({ id: "api-components", title: "All components" })}
        <h2>Reference</h2>
        {groups.slice(1).map(g => <Fragment key={g.id}>
          {item(g)}
          {family && family.id === g.id && <div className="topic-children">
            {api.filter(p => p.group === g.group).map(item)}
          </div>}
        </Fragment>)}
      </>}
    </Fragment>)}
  </nav>;
}
