import { Button } from "@base-ui/react/button";
import { Form } from "@base-ui/react/form";
import { Input } from "@base-ui/react/input";
import { useContext, useRef, useState } from "react";
import { ActiveHash, GuideLink } from "../components/GuideLink";
import { Icon } from "../components/Icon";
import { SearchTrigger } from "../components/SearchTrigger";
import { useHydrated } from "../components/useHydrated";
import { pages, type Page } from "../navigation";
import { directory, groups } from "./groups";
import { ApiTitle, Related } from "./Inline";
import { nameRank, topicsFor } from "./tasks";

const families = groups.map(group => ({
  ...group,
  topics: topicsFor(group.group, [...pages.values()].filter(p => p.group === group.group)),
}));
const curated = [
  { id: "api-components-sidebar-item--onExpandedChange", title: "SidebarItem.onExpandedChange" },
  { id: "api-packages-appkit--NSWindow", title: "NSWindow" },
  { id: "api-packages-react--runApp", title: "React runApp" },
  { id: "api-swift-foreign-views-modules-native-component", title: "NativeComponent" },
  { id: "api-cli-checkout--create-app", title: "bun run create-app" },
  { id: "api-config-module", title: "module.json" },
];

// Each browser history entry gets its own filter. Back restores the list, but
// following a new link to a family or one of its headings starts unfiltered.
const filters = new Map<string, string>();

function Results({ items, label, compact }: { items: Page[]; label: string; compact?: boolean }) {
  return <ul className={compact ? "api-results compact" : "api-results"} aria-label={label}>
    {items.map(item => <li key={item.id}>
      <GuideLink id={item.id} title={compact ? item.description : undefined}>
        <strong><ApiTitle title={item.title} /></strong>
        <span>{item.description}</span>
        <Icon name="chevron" />
      </GuideLink>
    </li>)}
  </ul>;
}

function Directory() {
  return <>
    <ul className="families" aria-label="Reference categories">
      {families.map(g => <li key={g.id}>
        <GuideLink id={g.id}>
          <span className="family-icon"><Icon name={g.icon} /></span>
          <strong>{g.title}<Icon name="arrowRight" /></strong>
          <span>{g.description}</span>
        </GuideLink>
      </li>)}
    </ul>
    <h2 id="jump">Jump to an API</h2>
    <Related links={curated} />
    <p>To find a property or method, open <strong>Search docs</strong> and type a name such as <code>SidebarItem.onExpandedChange</code>.</p>
    <p>New to Foreign Views? <GuideLink id="quickstart">Build your first app</GuideLink> or <GuideLink id="apps">explore the examples</GuideLink>.</p>
  </>;
}

export function ReferenceIndex({ id }: { id: string }) {
  const ready = useHydrated();
  const hash = useContext(ActiveHash);
  const entry = ready ? history.state?.__TSR_key ?? history.state?.entry : undefined;
  const key = id + ":" + (entry ?? hash);
  const [filter, setFilter] = useState({ key, value: filters.get(key) ?? "" });
  const query = key === filter.key ? filter.value : filters.get(key) ?? "";
  function update(value: string) {
    setFilter({ key, value });
    if (entry != null) {
      if (value) filters.set(key, value);
      else filters.delete(key);
    }
  }

  const results = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const family = families.find(g => g.id === id);
  const current = family ?? directory;
  const keywords = query.trim().toLowerCase();
  const words = keywords.split(/\s+/);
  const matches = (family ? [family] : families).flatMap(group => group.topics.flatMap(topic =>
    topic.pages.filter(page => {
      const text = [group.title, topic.title, page.title, page.path, page.description].join(" ").toLowerCase();
      return words.every(word => text.includes(word));
    }))).sort((a, b) => nameRank(a.title, keywords) - nameRank(b.title, keywords));

  return <article className="reference-index" id={id} data-family={family?.group}>
    <h1>{current.title}</h1>
    <p>{current.description}</p>
    <Form role="search" aria-label="Filter API pages" className="api-filter" hidden={!ready}
      data-filter-form="" onReset={() => update("")}
      onSubmit={event => {
        event.preventDefault();
        results.current?.querySelector<HTMLElement>("a, [data-search-query]")?.click();
      }}>
      <Icon name="search" />
      <Input type="search" ref={input} autoComplete="off" value={query} spellCheck={false}
        aria-label="Filter API pages" placeholder="Filter by name or task"
        onChange={event => update(event.target.value)} />
      <span role="status">{matches.length} {matches.length === 1 ? "page" : "pages"}</span>
    </Form>
    <div ref={results}>
      {keywords && <div data-markdown-ignore="">
        {matches.length > 0 ? <Results items={matches} label="Matching pages" /> :
          <p className="api-empty">No pages match. <SearchTrigger query={query}>Search all docs</SearchTrigger> or{" "}
            <Button onClick={() => { update(""); input.current?.focus(); }}>clear the filter</Button>.</p>}
      </div>}
      {/* Keep the complete catalog available to Copy page and offline Markdown. */}
      <div hidden={!!keywords} data-filtered={!!keywords || undefined}>
        {family ? <>
          {family.topics.map(topic => <section className="api-topic" key={topic.id}>
            <h2 id={topic.id}>{topic.title}</h2>
            <Results items={topic.pages} label={topic.title}
              compact={family.group !== "Commands" && family.group !== "Configuration"} />
          </section>)}
          {family.group === "AppKit" && <p>To set a window’s content or close it, see{" "}
            <GuideLink id="api-packages-appkit--NSWindow">NSWindow</GuideLink> in the AppKit package.</p>}
        </> : <Directory />}
      </div>
    </div>
  </article>;
}
