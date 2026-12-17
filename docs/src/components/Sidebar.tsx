import { Collapsible } from "@base-ui/react/collapsible";
import { useContext, useLayoutEffect, useRef, type ReactNode } from "react";
import { appGroups } from "../apps-data";
import { guideGroups } from "../guides";
import { groups } from "../reference/groups";
import { GuideLink } from "./GuideLink";
import { Icon } from "./Icon";
import { Reading, type Section } from "./ReadingSession";
import { useHydrated } from "./useHydrated";

function TopicGroup({ name, active, children }: { name: string; active: boolean; children: ReactNode }) {
  const { expanded, toggle } = useContext(Reading);
  const open = expanded.has(name);
  const label = <>{name}<Icon name="chevron" /></>;
  if (!useHydrated()) return <details className="topic-group" open={open || active}>
    <summary className="topic-toggle" data-active={active || undefined}>{label}</summary>
    <div className="topic-children">{children}</div>
  </details>;

  return <Collapsible.Root className="topic-group" open={open} onOpenChange={next => toggle(name, next)}>
    <h2><Collapsible.Trigger className="topic-toggle" data-active={active || undefined}>
      {label}
    </Collapsible.Trigger></h2>
    <Collapsible.Panel className="topic-children" keepMounted>{children}</Collapsible.Panel>
  </Collapsible.Root>;
}

export function Sidebar({ section, current, group, close }: {
  section: Section; current: string; group?: string; close: () => void;
}) {
  const nav = useRef<HTMLElement>(null);
  const { expanded } = useContext(Reading);
  const ready = useHydrated();
  const visible = section === "Reference" || !group || expanded.has(group);
  useLayoutEffect(() => {
    const list = nav.current;
    const link = list?.querySelector<HTMLElement>(visible ? "a[aria-current]" : ".topic-toggle[data-active]");
    if (!link || !list) return;
    const reveal = () => {
      if (!list.clientHeight) return;
      const { top, bottom } = link.getBoundingClientRect();
      const bounds = list.getBoundingClientRect();
      if (top < bounds.top || bottom > bounds.bottom) {
        list.scrollTop += (top + bottom - bounds.top - bounds.bottom) / 2;
      }
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(list);
    return () => observer.disconnect();
  }, [current, ready, visible]);

  function item(id: string, title: string) {
    return <GuideLink key={id} id={id} aria-current={current === id ? "page" : undefined} onClick={close}>
      {title}
    </GuideLink>;
  }

  return <nav ref={nav} id="topics" aria-label={section}>
    {section === "Guides" && [...guideGroups].map(([name, entries]) =>
      <TopicGroup key={name} name={name} active={group === name}>
        {entries.map(guide => item(guide.id, guide.title))}
      </TopicGroup>
    )}
    {section === "Reference" && groups.map(family =>
      <GuideLink key={family.id} id={family.id} onClick={close}
        aria-current={current === family.id ? "page" : group === family.group ? "location" : undefined}>
        <Icon name={family.icon} />{family.title}
      </GuideLink>
    )}
    {section === "Examples" && [...appGroups].map(([name, entries]) =>
      <TopicGroup key={name} name={name} active={group === name}>
        {entries.map(app => item(app.id, app.name))}
      </TopicGroup>
    )}
  </nav>;
}
