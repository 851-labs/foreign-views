import { useEffect, useRef, useState } from "react";
import type { Page } from "../navigation";
import { fragmentOf } from "../site";
import { GuideLink } from "./GuideLink";
import { Icon } from "./Icon";

export function Outline({ headings, hash, compact }: {
  headings: Page["headings"]; hash: string; compact?: boolean;
}) {
  const [active, setActive] = useState(headings[0]?.id);
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!headings.length) return;
    const elements = headings.map(item => document.getElementById(fragmentOf(item.id)));
    const anchor = hash && document.getElementById(fragmentOf(hash));
    const heading = anchor && (anchor.closest(".entry-group")?.querySelector("h2") ?? anchor);
    const selected = heading ? elements.indexOf(heading) : -1;
    const header = document.querySelector("header.masthead");

    function followScroll() {
      const last = window.scrollY > 0 && window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
      const threshold = (header?.clientHeight ?? 0) + 44;
      const rects = elements.map(el => el?.getClientRects()[0]);
      let index = rects.findLastIndex(rect => rect && rect.top <= threshold);
      if (index < 0) index = rects.findIndex(Boolean);
      if (document.documentElement.scrollHeight <= innerHeight && selected >= 0 && rects[selected]) {
        index = selected;
      } else if (last) {
        // Near the end of a page several headings can share one scroll position.
        const top = anchor ? anchor.getClientRects()[0]?.top : -1;
        index = selected >= 0 && top >= 0 && top < innerHeight ? selected : rects.findLastIndex(Boolean);
      }
      setActive(headings[index]?.id);
    }
    followScroll();
    // A filter or disclosure can move headings without a scroll event.
    const resize = new ResizeObserver(followScroll);
    const article = document.querySelector("#main article");
    if (article) resize.observe(article);
    window.addEventListener("scroll", followScroll, { passive: true });
    window.addEventListener("resize", followScroll);
    return () => {
      resize.disconnect();
      window.removeEventListener("scroll", followScroll);
      window.removeEventListener("resize", followScroll);
    };
  }, [headings, hash]);
  useEffect(() => {
    const rail = nav.current?.parentElement;
    const link = nav.current?.querySelector<HTMLElement>("a[aria-current=location]");
    if (!link || !rail?.clientHeight) return;
    const bounds = rail.getBoundingClientRect();
    const { top, bottom } = link.getBoundingClientRect();
    if (top < bounds.top) rail.scrollTop += top - bounds.top - 16;
    else if (bottom > bounds.bottom) rail.scrollTop += bottom - bounds.bottom + 16;
  }, [active]);
  if (!headings.length) return null;
  return <nav ref={nav} aria-label="On this page">
    {!compact && <h2><Icon name="list" />On this page</h2>}
    {headings.map(({ id, title }) =>
      <GuideLink key={id} id={id} aria-current={id === active ? "location" : undefined}>{title}</GuideLink>
    )}
  </nav>;
}
