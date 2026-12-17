import { useContext, useLayoutEffect, useRef, useState } from "react";
import { apps, facets, findApps, type Filters } from "../apps-data";
import { GuideLink } from "./GuideLink";
import { Icon } from "./Icon";
import { Media } from "./Screenshot";

const fields = Object.keys(facets) as (keyof typeof facets)[];

export function AppFinder() {
  const [ready, setReady] = useState(false);
  const [filters, setFilters] = useState<Filters>({});
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLUListElement>(null);
  const media = useContext(Media);
  const matches = findApps(filters);
  const active = Object.values(filters).some(Boolean);
  useLayoutEffect(() => setReady(true), []);

  // Only filter the index. Every walkthrough remains a valid destination for
  // the page outline, history, global search and links from the offline reader.
  return <div className="app-finder">
    <form hidden={!ready} role="search" aria-label="Find an example app" onSubmit={event => {
      event.preventDefault();
      results.current?.querySelector("a")?.click();
    }}>
      <label className="app-search">
        <Icon name="search" />
        <input ref={input} type="search" aria-label="Search example apps" autoComplete="off" spellCheck={false}
          placeholder="Search by app, task or API" value={filters.query ?? ""}
          onChange={event => setFilters({ ...filters, query: event.target.value })} />
      </label>
      <div className="app-filters">
        {fields.map(key => <label key={key}>{facets[key].label}
          <select value={filters[key] ?? ""} onChange={event => setFilters({ ...filters, [key]: event.target.value })}>
            <option value="">All</option>
            {facets[key].options.map(value => <option key={value}>{value}</option>)}
          </select>
        </label>)}
      </div>
      <div className="app-count">
        <span role="status" aria-atomic="true">{matches.length} of {apps.length} examples</span>
        <button type="button" disabled={!active} onClick={() => {
          setFilters({});
          input.current?.focus();
        }}>Clear filters</button>
      </div>
    </form>
    {!matches.length && <p className="app-empty">
      <strong>No matching apps.</strong> Clear a filter or try a shorter search like “PDF”, “sidebar” or “Metal”.
    </p>}
    <ul className="app-gallery" aria-label="Example walkthroughs" ref={results}>
      {matches.map(app => <li key={app.key}>
        <GuideLink id={app.id}>
          <img data-markdown-src={"/media/" + app.image.file} src={media(app.image.file)} alt="" width={app.image.width} height={app.image.height} loading="lazy" />
          <span>
            <strong>{app.name}</strong>
            <span>{app.task}</span>
            <small>{app.renderers.join(" · ")}</small>
          </span>
        </GuideLink>
      </li>)}
    </ul>
  </div>;
}
