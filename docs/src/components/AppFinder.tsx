import { useContext, useRef, useState } from "react";
import { useHydrated } from "./useHydrated";
import { Button } from "@base-ui/react/button";
import { Field } from "@base-ui/react/field";
import { Form } from "@base-ui/react/form";
import { Input } from "@base-ui/react/input";
import { Select } from "@base-ui/react/select";
import IconSelector from "@tabler/icons-react/icons/IconSelector";
import { appGroups, apps, facets, findApps, type Filters } from "../apps-data";
import { GuideLink } from "./GuideLink";
import { Icon } from "./Icon";
import { Media } from "./Screenshot";

const fields = (Object.keys(facets) as (keyof typeof facets)[]).map(key => ({
  key,
  label: facets[key].label,
  items: [{ value: "", label: "All" }, ...facets[key].options.map(value => ({ value, label: value }))],
}));

function FilterSelect({ field, value, onChange }: {
  field: typeof fields[number];
  value: string;
  onChange: (value: string | null) => void;
}) {
  const { key, label, items } = field;
  return <Field.Root name={key}>
    <Field.Label>{label}</Field.Label>
    <Select.Root items={items} value={value} onValueChange={onChange}>
      <Select.Trigger className="app-filter-trigger" data-filter={key}>
        <Select.Value />
        <Select.Icon><IconSelector size={16} stroke={1.75} aria-hidden="true" /></Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner className="app-filter-positioner" alignItemWithTrigger={false} align="start" sideOffset={5}>
          <Select.Popup className="app-filter-popup">
            <Select.List className="app-filter-list">
              {items.map(item => <Select.Item key={item.value} value={item.value} data-value={item.value}>
                <Select.ItemText>{item.label}</Select.ItemText>
                <Select.ItemIndicator><Icon name="check" /></Select.ItemIndicator>
              </Select.Item>)}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  </Field.Root>;
}

export function AppFinder({ hidden = false }: { hidden?: boolean }) {
  const ready = useHydrated();
  const [filters, setFilters] = useState<Filters>({});
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const media = useContext(Media);
  // Keep the filters when a reader opens an example and goes Back.
  if (hidden) return null;
  const matches = findApps(filters);
  const active = Object.values(filters).some(Boolean);

  function update(key: keyof Filters, value: string | null) {
    setFilters(current => ({ ...current, [key]: value ?? "" }));
  }

  // A search ranks close matches first, even when they belong to different tasks.
  const groups = active ? new Map([["", matches]]) : appGroups;
  return <div className="app-finder">
    <Form hidden={!ready} role="search" aria-label="Find an example app"
      onFormSubmit={() => results.current?.querySelector("a")?.click()}>
      {/* Mount controls after hydration so generated field IDs stay out of the guide index. */}
      {ready && <>
        <Field.Root name="query" className="app-search">
          <Icon name="search" />
          <Input ref={input} type="search" aria-label="Search example apps" autoComplete="off" spellCheck={false}
            placeholder="Search by app, task or API" value={filters.query ?? ""}
            onValueChange={value => update("query", value)} />
        </Field.Root>
        {/* Keep Return in the search box working alongside the select inputs. */}
        <Button type="submit" hidden>Open first match</Button>
        <div className="app-filters">
          {fields.map(field => <FilterSelect key={field.key} field={field} value={filters[field.key] ?? ""}
            onChange={value => update(field.key, value)} />)}
        </div>
        <div className="app-count">
          <span role="status" aria-atomic="true">{matches.length} of {apps.length} examples</span>
          <Button type="button" disabled={!active} onClick={() => {
            setFilters({});
            input.current?.focus();
          }}>Clear filters</Button>
        </div>
      </>}
    </Form>
    {!matches.length && <p className="app-empty">
      <strong>No matching apps.</strong> Clear a filter or try a shorter search like “PDF”, “sidebar” or “Metal”.
    </p>}
    <div ref={results}>
      {matches.length > 0 && [...groups].map(([group, examples]) =>
        <div className="app-group" key={group}>
          {group && <strong className="app-group-title">{group}</strong>}
          <ul className="app-gallery" aria-label={group || "Matching examples"}>
            {examples.map(app => <li key={app.key}>
              <GuideLink id={app.id}>
                <img data-markdown-src={"/media/" + app.image.file} src={media(app.image.file)} alt=""
                  width={app.image.width} height={app.image.height} loading="lazy" />
                <span>
                  <strong>{app.name}</strong>
                  <span>{app.task}</span>
                  <small>{app.renderers.join(" · ")}</small>
                </span>
              </GuideLink>
            </li>)}
          </ul>
        </div>)}
    </div>
  </div>;
}
