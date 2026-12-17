import { useEffect, useState } from "react";
import { fragmentOf } from "../site";
import { GuideLink } from "./GuideLink";

export function Outline({ headings }: { headings: { id: string; title: string }[] }) {
  const [active, setActive] = useState(headings[0]?.id);

  useEffect(() => {
    const elements = headings.map(item => document.getElementById(fragmentOf(item.id)));
    function followScroll() {
      const last = window.scrollY > 0 && window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
      const index = last ? headings.length - 1 : elements.findLastIndex(h => h && h.getBoundingClientRect().top <= 128);
      setActive(headings[Math.max(0, index)]?.id);
    }
    followScroll();
    window.addEventListener("scroll", followScroll, { passive: true });
    window.addEventListener("resize", followScroll);
    return () => {
      window.removeEventListener("scroll", followScroll);
      window.removeEventListener("resize", followScroll);
    };
  }, [headings]);

  return <nav className="outline" aria-label="On this page" hidden={!headings.length}>
    <h2>On this page</h2>
    {headings.map(({ id, title }) =>
      <GuideLink key={id} id={id} aria-current={id === active ? "location" : undefined}>{title}</GuideLink>
    )}
  </nav>;
}
