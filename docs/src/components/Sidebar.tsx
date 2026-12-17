import { Fragment, useLayoutEffect, useRef } from "react";
import { guides } from "../guides";
import { directory, groups } from "../reference/groups";
import type { Page } from "../navigation";
import { GuideLink } from "./GuideLink";
import { Icon, type IconName } from "./Icon";

export function Sidebar({ current, open = false, close, catalog }: {
  current?: string; open?: boolean; close?: () => void; catalog?: Map<string, Page>;
}) {
  const nav = useRef<HTMLElement>(null);
  const page = current && catalog?.get(current);
  const reference = page && (page.path === "api" || page.path.startsWith("api/"));
  const family = page && groups.find(item => item.id === current || item.group === page.group);
  useLayoutEffect(() => {
    const list = nav.current;
    const link = list?.querySelector<HTMLAnchorElement>("a[aria-current=page]");
    if (!link || !list || !list.clientHeight) return;
    if (open) link.focus({ preventScroll: true });
    if (link.offsetTop < list.scrollTop) list.scrollTop = Math.max(0, link.offsetTop - 40);
    else if (link.offsetTop + link.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = link.offsetTop + link.offsetHeight - list.clientHeight + 28;
    }
  }, [current, open]);

  function item({ id, title, icon }: { id: string; title: string; icon?: IconName }) {
    return <GuideLink key={id} id={id} aria-current={current === id ? "page" : undefined} onClick={close}>
      {icon && <Icon name={icon} />}<span>{title.replace("@foreign-views/", "")}</span>
    </GuideLink>;
  }

  return <nav ref={nav} id="topics" aria-label="Documentation">
    {reference ? <>
      {item({ id: "overview", title: "Guides", icon: "book" })}
      {item({ id: "apps", title: "Example apps", icon: "apps" })}
      <h2>Reference</h2>
      {item({ ...directory, title: "All APIs" })}
      {groups.map(entry => item(entry))}
      {family && <>
        <h2>{family.title}</h2>
        {[...catalog!.values()].filter(row => row.group === family.group).map(row => item(row))}
      </>}
    </> : guides.map((guide, i) =>
      <Fragment key={guide.id}>
        {current && guide.id === "apps" && <>
          <h2>Reference</h2>
          {item({ ...directory, icon: "code" })}
        </>}
        {guides[i - 1]?.group !== guide.group && <h2>{guide.group}</h2>}
        {item(guide)}
      </Fragment>
    )}
  </nav>;
}
