import { GuideLink } from "../components/GuideLink";
import { Icon } from "../components/Icon";
import { sectionFor } from "../guides";
import { owner } from "../navigation";
import { codeLink } from "../site";
import type { Link } from "./model";

// Prefer a line break at the final slash over splitting a package name.
export function ApiTitle({ title }: { title: string }) {
  const slash = title.lastIndexOf("/") + 1;
  return slash ? <>{title.slice(0, slash)}<wbr />{title.slice(slash)}</> : title;
}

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

export function RelatedResources({ links }: { links?: Link[] }) {
  if (!links?.length) return null;
  const groups: Record<string, Link[]> = { Guides: [], Examples: [], Reference: [], Sources: [] };
  for (const link of links) {
    const group = "id" in link ? sectionFor(owner(link.id) ?? link.id) : "Sources";
    groups[group].push(link);
  }
  return <section className="api-resources">
    <h2 id="related">Related resources</h2>
    {Object.entries(groups).map(([name, items]) => items.length > 0 && <div key={name}>
      <h3>{name}</h3>
      <Related links={items} />
    </div>)}
  </section>;
}
