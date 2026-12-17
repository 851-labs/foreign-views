import { useEffect, useRef, useState } from "react";
import { fragmentOf } from "../site";
import { GuideLink } from "./GuideLink";
import { Icon } from "./Icon";
import { PageLinks } from "./PageActions";

export function Outline({ headings, guide, view, hash }: {
  hash: string;
  headings: { id: string; title: string }[]; guide: string; view?: () => void;
}) {
  const [active, setActive] = useState(headings[0]?.id);
  const aside = useRef<HTMLElement>(null);
  useEffect(() => {
    const elements = headings.map(item => document.getElementById(fragmentOf(item.id)));
    const anchor = hash && document.getElementById(fragmentOf(hash));
    const heading = anchor && (anchor.closest(".entry-group")?.querySelector("h2") ?? anchor);
    const selected = heading ? elements.indexOf(heading) : -1;
    function followScroll() {
      const last = window.scrollY > 0 && window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
      let index = elements.findLastIndex(h => h && h.getBoundingClientRect().top <= 100);
      if (last) {
        // Near the end of a page several headings can share one scroll position.
        const top = anchor ? anchor.getBoundingClientRect().top : -1;
        index = selected >= 0 && top >= 0 && top < innerHeight ? selected : headings.length - 1;
      }
      setActive(headings[Math.max(0, index)]?.id);
    }
    followScroll();
    window.addEventListener("scroll", followScroll, { passive: true });
    window.addEventListener("resize", followScroll);
    return () => {
      window.removeEventListener("scroll", followScroll);
      window.removeEventListener("resize", followScroll);
    };
  }, [headings, hash]);
  useEffect(() => {
    const rail = aside.current;
    const link = rail?.querySelector<HTMLElement>("a[aria-current=location]");
    if (!link || !rail?.clientHeight) return;
    if (link.offsetTop < rail.scrollTop) rail.scrollTop = Math.max(0, link.offsetTop - 45);
    else if (link.offsetTop + link.offsetHeight > rail.scrollTop + rail.clientHeight) {
      rail.scrollTop = link.offsetTop + link.offsetHeight - rail.clientHeight + 16;
    }
  }, [active]);
  return <aside className="outline" ref={aside}>
    {!!headings.length && <nav aria-label="On this page">
      <h2><Icon name="list" />On this page</h2>
      {headings.map(({ id, title }) =>
        <GuideLink key={id} id={id} aria-current={id === active ? "location" : undefined}>{title}</GuideLink>
      )}
    </nav>}
    <PageLinks guide={guide} view={view} />
  </aside>;
}
