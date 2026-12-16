import { Fragment, useLayoutEffect, useRef } from "react";
import { guides } from "../guides";
import { GuideLink } from "./GuideLink";
import { Icon } from "./Icon";

export function Sidebar({ current, open = false, close }: {
  current?: string; open?: boolean; close?: () => void;
}) {
  const nav = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const list = nav.current;
    const link = list?.querySelector<HTMLAnchorElement>("a[aria-current=page]");
    if (!link || !list || !list.clientHeight) return;
    if (open) link.focus({ preventScroll: true });
    if (link.offsetTop < list.scrollTop) list.scrollTop = link.offsetTop;
    else if (link.offsetTop + link.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = link.offsetTop + link.offsetHeight - list.clientHeight;
    }
  }, [current, open]);

  return <nav ref={nav} id="topics" aria-label="Documentation">
    {guides.map(({ id, title, icon, group }, i) =>
      <Fragment key={id}>
        {guides[i - 1]?.group !== group && <h2>{group}</h2>}
        <GuideLink id={id} aria-current={current === id ? "page" : undefined} onClick={close}>
          <Icon name={icon} />{title}
        </GuideLink>
      </Fragment>
    )}
  </nav>;
}
