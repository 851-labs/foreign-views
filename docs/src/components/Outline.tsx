import { memo, useLayoutEffect, useRef, useState, type ReactElement } from "react";
import type { Heading } from "../navigation";
import { fragmentOf } from "../site";
import { GuideLink } from "./GuideLink";
import { Icon } from "./Icon";

interface Stop { id: string; top: number }

// Positions are measured only when the article changes size or visibility.
// A scroll through a long package page should never remeasure every symbol.
export function headingAt(stops: Stop[], top: number) {
  let low = 0, high = stops.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (stops[middle].top <= top) low = middle + 1;
    else high = middle;
  }
  return stops[Math.max(0, low - 1)]?.id;
}

const OutlineLink = memo(function OutlineLink({ item, previous, active }: {
  item: Heading; previous?: number; active: boolean;
}) {
  return <GuideLink id={item.id} data-level={item.level ?? 2} data-previous-level={previous}
    aria-current={active ? "location" : undefined}>
    {item.code ? <code>{item.title}</code> : item.title}
  </GuideLink>;
});

// Preserve the article hierarchy in the accessibility tree, even when
// list-style is removed for the stepped guide line.
function outlineList(links: Heading[], active?: string) {
  let index = 0;
  function list(level: number): ReactElement {
    const rows = [];
    while (index < links.length && (links[index].level ?? 2) === level) {
      const previous = index ? links[index - 1].level ?? 2 : undefined;
      const item = links[index++];
      rows.push(<li key={item.id}>
        <OutlineLink item={item} active={item.id === active} previous={previous} />
        {(links[index]?.level ?? 2) > level && list(level + 1)}
      </li>);
    }
    return <ul role="list">{rows}</ul>;
  }
  return list(2);
}

export function Outline({ headings, hash, compact }: {
  headings: Heading[]; hash: string; compact?: boolean;
}) {
  const [links, setLinks] = useState(headings);
  const [active, setActive] = useState<string | undefined>(headings[0]?.id);
  const nav = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const article = document.querySelector("#main article");
    if (!article || !headings.length) return;
    const header = document.querySelector("header.masthead");
    const anchor = document.getElementById(fragmentOf(hash));
    const target = anchor?.parentElement?.dataset.section ?? anchor?.id;
    let stops: Stop[], selected: Stop | undefined, threshold: number, height: number;

    function followScroll() {
      const y = window.scrollY;
      const last = y > 0 && y + innerHeight >= height - 2;
      // Near the end, several headings can share one scroll position.
      if (selected && (height <= innerHeight || (last && selected.top >= y && selected.top < y + innerHeight))) {
        setActive(selected.id);
      } else {
        setActive(last ? stops.at(-1)?.id : headingAt(stops, y + threshold));
      }
    }

    function measure() {
      stops = [];
      selected = undefined;
      const visible: Heading[] = [];
      const y = window.scrollY;
      function add(item: Heading, nested = false) {
        const id = fragmentOf(item.id);
        const rect = document.getElementById(id)?.getClientRects()[0];
        // Keep filtered directory links available to clear the filter. A
        // disclosure's children belong in the outline only while expanded.
        if (nested && !rect) return;
        visible.push(item);
        if (!rect) return;
        const stop = { id: item.id, top: rect.top + y };
        stops.push(stop);
        if (id === target) selected = stop;
        if (item.members?.length && document.getElementById(fragmentOf(item.members[0].id))?.getClientRects().length) {
          for (const child of item.members) add(child, true);
        }
      }
      for (const heading of headings) add(heading);
      setLinks(old => old.length === visible.length && old.every((h, i) => h === visible[i]) ? old : visible);
      threshold = (header?.clientHeight ?? 0) + 44;
      height = document.documentElement.scrollHeight;
      followScroll();
    }

    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(article);
    const visibility = new MutationObserver(measure);
    visibility.observe(article, { subtree: true, attributes: true, attributeFilter: ["hidden"] });
    window.addEventListener("scroll", followScroll, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      resize.disconnect();
      visibility.disconnect();
      window.removeEventListener("scroll", followScroll);
      window.removeEventListener("resize", measure);
    };
  }, [headings, hash]);

  useLayoutEffect(() => {
    const rail = nav.current?.parentElement;
    const link = nav.current?.querySelector<HTMLElement>("a[aria-current=location]");
    if (!link || !rail?.clientHeight) return;
    const bounds = rail.getBoundingClientRect();
    const { top, bottom } = link.getBoundingClientRect();
    if (top < bounds.top) rail.scrollTop += top - bounds.top - 16;
    else if (bottom > bounds.bottom) rail.scrollTop += bottom - bounds.bottom + 16;
  }, [active, links]);

  if (!headings.length) return null;
  return <nav ref={nav} aria-label="On this page">
    {!compact && <h2><Icon name="list" />On this page</h2>}
    {outlineList(links, active)}
  </nav>;
}
