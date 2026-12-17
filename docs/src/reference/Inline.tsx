import { GuideLink } from "../components/GuideLink";
import { Icon } from "../components/Icon";
import { codeLink } from "../site";
import type { Link } from "./model";

// Only the inline code convention is special. All prose remains React text.
export function Inline({ children }: { children: string }) {
  return <>{children.split(/(`[^`\n]+`)/g).map((s, i) =>
    i % 2 ? <code key={i}>{s.slice(1, -1)}</code> : s)}</>;
}

export function Related({ links }: { links?: Link[] }) {
  if (!links?.length) return null;
  return <ul className="related">
    {links.map((link, i) => <li key={i}>
      {"id" in link ? <GuideLink id={link.id}>{link.title}</GuideLink> :
        <a href={"source" in link ? codeLink(link.source) : link.url}>{link.title} <Icon name="external" /></a>}
    </li>)}
  </ul>;
}
