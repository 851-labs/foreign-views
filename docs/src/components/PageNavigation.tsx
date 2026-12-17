import { Fragment } from "react";
import { appFor, apps } from "../apps-data";
import { lessons, sectionFor } from "../guides";
import { pages, type Page } from "../navigation";
import { directory, groups } from "../reference/groups";
import { memberId } from "../reference/model";
import { topicsFor } from "../reference/tasks";
import { home } from "../site";
import { GuideLink } from "./GuideLink";
import { Icon } from "./Icon";
import type { Section } from "./ReadingSession";

type Entry = { id: string; title: string };

interface Position {
  section: Section;
  current: string;
  group?: string;
  trail: { id?: string; title: string }[];
  siblings: readonly Entry[];
  headings: Page["headings"];
}

// The title is already the page's h1. Breadcrumbs show its parents only.
export function positionFor(guide: string, hash: string): Position {
  const page = pages.get(guide)!;
  const section = sectionFor(guide);
  const headings = page.headings;
  if (section === "Guides") {
    return { section, current: guide, group: page.group, headings, siblings: lessons,
      trail: [{ id: home, title: section }, { title: page.group }] };
  }
  if (section === "Examples") {
    const app = appFor(hash);
    const root = { id: guide, title: section };
    return { section, current: app?.id ?? guide, group: app?.group,
      trail: app ? [root, { title: app.group }] : [root],
      headings: app?.headings ?? headings,
      siblings: app ? apps.map(({ id, name }) => ({ id, title: name })) : [] };
  }

  const root = { id: directory.id, title: section };
  const family = groups.find(g => g.group === page.group);
  if (!family) return { section, current: guide, headings, siblings: [], trail: [root] };
  const details = [...pages.values()].filter(item => item.group === family.group);
  const topics = topicsFor(family.group, details);
  const topic = topics.find(t => t.pages.includes(page))!;
  return { section, current: guide, group: family.group, headings,
    trail: [root, family, { id: memberId(family.id, topic.id), title: topic.title }],
    siblings: topics.flatMap(t => t.pages) };
}

export function Breadcrumbs({ trail }: Pick<Position, "trail">) {
  return <nav className="breadcrumbs" aria-label="Breadcrumb">
    {trail.map(({ id, title }, index) => <Fragment key={id ?? title}>
      {index > 0 && <Icon name="chevron" />}
      {id ? <GuideLink id={id}>{title}</GuideLink> : <span>{title}</span>}
    </Fragment>)}
  </nav>;
}

export function Pager({ current, section, siblings }: Pick<Position, "current" | "section" | "siblings">) {
  const i = siblings.findIndex(entry => entry.id === current);
  if (i === -1) return null;
  const previous = siblings[i - 1], next = siblings[i + 1];
  const label = section === "Reference" ? "Adjacent entries" : "Adjacent " + section.toLowerCase();
  return <nav className="pager" aria-label={label}>
    {previous && <GuideLink id={previous.id} className="previous" rel="prev">
      <small>Previous</small>{previous.title}
    </GuideLink>}
    {next && <GuideLink id={next.id} className="next" rel="next">
      <small>Next</small>{next.title}
    </GuideLink>}
  </nav>;
}
