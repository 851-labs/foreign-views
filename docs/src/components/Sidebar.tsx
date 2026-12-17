import { Collapsible } from "@base-ui/react/collapsible";
import { useContext, useLayoutEffect, useRef, type ReactNode } from "react";
import { appGroups } from "../apps-data";
import { guideGroups } from "../guides";
import { pages } from "../navigation";
import { groups } from "../reference/groups";
import { packageGroups, topicsFor } from "../reference/tasks";
import { GuideLink } from "./GuideLink";
import { Icon } from "./Icon";
import { Reading, type Section } from "./ReadingSession";
import { useHydrated } from "./useHydrated";

const packageTopics = topicsFor("Packages", [...pages.values()].filter(page => page.group === "Packages"));

function TopicGroup({ name, children }: { name: string; children: ReactNode }) {
  return <section className="topic-group">
    <h2>{name}</h2>
    <div className="topic-children">{children}</div>
  </section>;
}

function PackageItem({ id, name, active, link, children }: {
  id: string; name: string; active: boolean; link: ReactNode; children: ReactNode;
}) {
  const { expandedPackages, setPackageOpen } = useContext(Reading);
  const open = expandedPackages.has(id);
  // Package names navigate. Their adjacent chevrons only toggle the entry points.
  const props = {
    className: "topic-toggle",
    "data-active": active || undefined,
    "aria-label": name + " entry points",
  };
  if (!useHydrated()) return <div className="package-item">
    {link}
    <details open={open || active}>
      <summary {...props}><Icon name="chevron" /></summary>
      <div className="topic-children">{children}</div>
    </details>
  </div>;

  return <Collapsible.Root className="package-item" open={open} onOpenChange={next => setPackageOpen(id, next)}>
    {link}
    <Collapsible.Trigger {...props}><Icon name="chevron" /></Collapsible.Trigger>
    <Collapsible.Panel className="topic-children" keepMounted>{children}</Collapsible.Panel>
  </Collapsible.Root>;
}

export function Sidebar({ section, current, group, close }: {
  section: Section; current: string; group?: string; close: () => void;
}) {
  const nav = useRef<HTMLElement>(null);
  const { expandedPackages, setPackageOpen } = useContext(Reading);
  const ready = useHydrated();
  const activePackage = group === "Packages"
    ? packageTopics.find(topic => topic.pages.some(page => page.id === current))?.pages[0].id : undefined;
  const visible = !activePackage || current === activePackage || expandedPackages.has(activePackage);
  useLayoutEffect(() => {
    if (activePackage) setPackageOpen(activePackage, true);
  }, [activePackage, current, setPackageOpen]);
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

  function item(id: string, title: string, className?: string) {
    return <GuideLink key={id} id={id} className={className} aria-current={current === id ? "page" : undefined} onClick={close}>
      {title}
    </GuideLink>;
  }

  return <nav ref={nav} id="topics" aria-label={section}>
    {section === "Guides" && [...guideGroups].map(([name, entries]) =>
      <TopicGroup key={name} name={name}>
        {entries.map(guide => item(guide.id, guide.title))}
      </TopicGroup>
    )}
    {section === "Reference" && <>
      {groups.map(family =>
        <GuideLink key={family.id} id={family.id} onClick={close}
          aria-current={current === family.id ? "page" : !activePackage && group === family.group ? "location" : undefined}>
          <Icon name={family.icon} />{family.title}
        </GuideLink>
      )}
      {packageGroups.map(({ title, packages }) => <section className="package-group" key={title}>
        <h2>{title}</h2>
        {packages.map(({ id, title: name }) => {
          const [root, ...entries] = packageTopics.find(topic => topic.pages[0].id === id)!.pages;
          const link = item(id, name, "package-name");
          if (!entries.length) return link;
          return <PackageItem key={id} id={id} name={name} active={activePackage === id} link={link}>
            {entries.map(entry =>
              <GuideLink key={entry.id} id={entry.id} onClick={close} title={entry.title}
                aria-label={entry.title} aria-current={current === entry.id ? "page" : undefined}>
                <code>{entry.path.slice(root.path.length)}</code>
              </GuideLink>
            )}
          </PackageItem>;
        })}
      </section>)}
    </>}
    {section === "Examples" && [...appGroups].map(([name, entries]) =>
      <TopicGroup key={name} name={name}>
        {entries.map(app => item(app.id, app.name))}
      </TopicGroup>
    )}
  </nav>;
}
