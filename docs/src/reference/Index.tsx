import { Form } from "@base-ui/react/form";
import { Input } from "@base-ui/react/input";
import { Button } from "@base-ui/react/button";
import { useRef, useState } from "react";
import { useHydrated } from "../components/useHydrated";
import { GuideLink } from "../components/GuideLink";
import { Icon } from "../components/Icon";
import { pages } from "../navigation";
import { directory, groups } from "./groups";
import { Related } from "./Inline";

const all = [...pages.values()].filter(p => p.group !== "Reference" && p.path.startsWith("api/"));
const curated = [
  { id: "api-components-sidebar-item--onExpandedChange", title: "SidebarItem.onExpandedChange" },
  { id: "api-appkit-ns-button", title: "NSButton" },
  { id: "api-packages-react--runApp", title: "React runApp" },
  { id: "api-swift-foreign-views-modules-native-component", title: "NativeComponent" },
  { id: "api-cli-checkout--create-app", title: "bun run create-app" },
  { id: "api-config-module", title: "module.json" },
];

export function ReferenceIndex({ id }: { id: string }) {
  const [query, setQuery] = useState("");
  const ready = useHydrated();
  const first = useRef<HTMLUListElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const group = groups.find(g => g.id === id);
  const current = group ?? directory;
  const catalog = all.filter(p => !group || group.group === p.group);
  const keywords = query.trim().toLowerCase();
  const matches = catalog.filter(p => keywords.split(/\s+/).every(w =>
    [p.title, p.path, p.group, p.description].join(" ").toLowerCase().includes(w)));
  const showFamilies = !group && !keywords;

  return <article className="reference-index" id={id}>
    {group && <nav className="crumb" aria-label="Breadcrumb"><GuideLink id="api">API reference</GuideLink></nav>}
    <h1>{current.title}</h1>
    <p>{current.description}</p>
    <Form role="search" aria-label="Filter API pages" className="api-filter" hidden={!ready}
      onSubmit={e => { e.preventDefault(); first.current?.querySelector("a")?.click(); }}>
      <Icon name="search" />
      <Input type="search" ref={input} autoComplete="off" value={query} spellCheck={false}
        aria-label="Filter API pages" placeholder={group ? "Filter " + group.title.toLowerCase() : "Find a component, package or tool"}
        onChange={e => setQuery(e.target.value)} />
      <span role="status" aria-live="polite">{matches.length} {matches.length === 1 ? "page" : "pages"}</span>
    </Form>
    {showFamilies ? <>
      <ul className="families" ref={first} aria-label="Reference categories">
        {groups.map(g => <li key={g.id}>
          <GuideLink id={g.id}>
            <span className="family-icon"><Icon name={g.icon} /></span>
            <strong>{g.title}<span aria-hidden="true"><Icon name="arrowRight" /></span></strong>
            <span>{g.description}</span>
          </GuideLink>
        </li>)}
      </ul>
      <h2>Jump to an API</h2>
      <Related links={curated} />
      <p>To find a property or method, open <strong>Search docs</strong> with <kbd>⌘ K</kbd> and type a name such as <code>SidebarItem.onExpandedChange</code>.</p>
      <p>New to Foreign Views? <GuideLink id="first-app">Build your first window</GuideLink> or <GuideLink id="apps">explore the apps</GuideLink>.</p>
    </> :
      <ul className="api-results" ref={first} aria-label="API pages">
        {matches.map(item => <li key={item.id}>
          <GuideLink id={item.id}>
            <strong>{item.title}</strong>
            {!group && <small>{item.group}</small>}
            <span>{item.description}</span>
          </GuideLink>
        </li>)}
        {!matches.length && <li>No pages match. <Button onClick={() => {
          setQuery(""); input.current?.focus();
        }}>Clear filter</Button> or search all API members with <kbd>⌘ K</kbd>.</li>}
      </ul>}
  </article>;
}
