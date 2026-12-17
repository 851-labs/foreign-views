import { Disclosure } from "../components/Disclosure";
import { Form } from "@base-ui/react/form";
import { Input } from "@base-ui/react/input";
import { useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { Reading } from "../components/ReadingSession";
import { useHydrated } from "../components/useHydrated";
import { ActiveHash, GuideLink } from "../components/GuideLink";
import { Icon } from "../components/Icon";
import { HighlightedCode, Snippet, SnippetTabs } from "../components/Snippet";
import { codeLink, fragmentOf } from "../site";
import { sectionKey } from "./groups";
import { ApiTitle, Inline, Related, RelatedResources } from "./Inline";
import { memberId, pageId, type ApiEntry, type ApiPage, type Example } from "./model";
import { nameRank } from "./tasks";

function ExampleCode({ example }: { example: Example }) {
  const { language, title, code, note, source } = example;
  const file = language === "sh" ? undefined : title ?? (language === "swift" ? "Swift" : language === "json" ? "JSON" :
    language === "tsx" ? "TSX" : "TypeScript");
  return <div className="api-example" data-language={language}>
    {language === "sh" && title && <strong>{title}</strong>}
    {note && <p><Inline>{note}</Inline></p>}
    <Snippet file={file} language={language}>{code}</Snippet>
    {source && <a className="code-source" href={codeLink(source)}>Example source <Icon name="external" /></a>}
  </div>;
}

function Details({ item }: { item: ApiEntry | ApiPage }) {
  return item.details?.map((text, i) => <p key={i}><Inline>{text}</Inline></p>);
}

function Entry({ item, parent, nested = false }: { item: ApiEntry; parent: string; nested?: boolean }) {
  const id = memberId(parent, item.key);
  const current = useContext(ActiveHash) === id;
  const Tag = nested ? "h4" : "h3";
  return <section className={nested ? "api-entry nested" : "api-entry"} id={fragmentOf(id)} data-current={current || undefined}>
    <div className="entry-title">
      <Tag><GuideLink id={id} title="Link to this member">{item.name}</GuideLink></Tag>
      {item.role && <span>{item.role}</span>}
      {item.source && <a className="code-source" href={codeLink(item.source)}
        aria-label={"Source for " + item.name}>Source <Icon name="external" /></a>}
    </div>
    {item.signature && <pre className="signature"><HighlightedCode language={parent.startsWith("api-swift-") ? "swift" : "ts"}>{item.signature}</HighlightedCode></pre>}
    <p><Inline>{item.summary}</Inline></p>
    <Details item={item} />
    {!!item.imports?.length && <Snippet file="Import">{item.imports.join("\n")}</Snippet>}
    {item.examples?.map((example, i) => <ExampleCode key={i} example={example} />)}
    <Related links={item.links} />
    {!!item.members?.length && <Disclosure className="members"
      title={`${item.members.length} ${item.members.length === 1 ? "member" : "members"} of ${item.name}`}>
      {item.members.map(m => <Entry nested key={m.key} item={m} parent={id} />)}
    </Disclosure>}
  </section>;
}

function memberLinks(entries: ApiEntry[], parent: string, prefix = ""): { id: string; name: string; label: string }[] {
  return entries.flatMap(item => {
    const id = memberId(parent, item.key);
    const label = prefix + item.name;
    return [{ id, name: item.name, label },
      ...(item.members ? memberLinks(item.members, id, label + ".") : [])];
  });
}

function Jump({ page }: { page: ApiPage }) {
  const items = useMemo(() => memberLinks(page.sections.flatMap(s => s.entries), pageId(page.path)), [page]);
  const current = useContext(ActiveHash);
  const [query, setQuery] = useState("");
  const ready = useHydrated();
  const list = useRef<HTMLUListElement>(null);
  if (items.length < 2) return null;
  const long = items.length > 15;
  const term = query.trim().toLowerCase();
  const field = term.includes(".") ? "label" : "name";
  const hits = term
    ? items.filter(item => item[field].toLowerCase().includes(term))
      .sort((a, b) => nameRank(a[field], term) - nameRank(b[field], term))
    : items.filter(item => item.label === item.name);
  return <div className="jump">
    {long && <Form className="api-filter" role="search" aria-label="Find on this page" hidden={!ready}
      onSubmit={e => { e.preventDefault(); list.current?.querySelector("a")?.click(); }}>
      <Icon name="search" />
      <Input type="search" aria-label="Find on this page" placeholder="Find on this page" spellCheck={false}
        autoComplete="off" value={query} onChange={event => setQuery(event.target.value)} />
      <span role="status">{term ? hits.length + " of " + items.length : items.length + " members"}</span>
    </Form>}
    <ul className="member-list" aria-label="Jump to a member" ref={list}>
      {hits.map(({ id, label }) => <li key={id}>
        <GuideLink id={id} aria-current={current === id ? "location" : undefined}>{label}</GuideLink>
      </li>)}
      {!hits.length && <li>No matches. Try part of a name.</li>}
    </ul>
  </div>;
}

export function ReferencePage({ page, walkthrough }: { page: ApiPage; walkthrough?: ReactNode }) {
  const id = pageId(page.path);
  const reading = useContext(Reading);
  const variant = reading?.renderer === "solid" ? 1 : 0;
  const setVariant = (index: number) => reading.setRenderer(index ? "solid" : "react");
  const provider = page.provider;
  const examples = page.examples;
  const pair = page.group === "Components" && examples?.length === 2 &&
    examples[0].title === "React" && examples[1].title === "Solid" ? examples : undefined;
  const sharedNote = pair && pair[0].note === pair[1].note ? pair[0].note : undefined;
  return <article className="api-page" id={id} data-provider={provider?.name}>
    <h1><ApiTitle title={page.title} /></h1>
    <p><Inline>{page.summary}</Inline></p>
    <div className={provider && "api-provider"}>
      <div className="context">
        {provider && <strong>{provider.name}</strong>}
        {page.context?.map(t => <span key={t}>{t}</span>)}
        {!provider && page.source && <a className="code-source" href={codeLink(page.source)}>Source <Icon name="external" /></a>}
      </div>
      {provider && <div className="context api-sources">
        {page.source && <a className="code-source" href={codeLink(page.source)}>TypeScript declaration <Icon name="external" /></a>}
        {provider.source && <a className="code-source" href={codeLink(provider.source)}>Native implementation <Icon name="external" /></a>}
      </div>}
    </div>
    {pair && page.imports?.length === pair.length
      ? <SnippetTabs prefix={id + "-import"} label="Component import" active={variant} onSelect={setVariant}
          tabs={page.imports.map((code, i) => ({ label: pair[i].title!, file: "Import", language: "ts", code }))} />
      : page.imports?.map(line => <Snippet key={line} file="Import">{line}</Snippet>)}
    {provider && <div className="context api-exports">
      <strong>Exports</strong>
      {provider.exports.map(item => <GuideLink key={item.id} id={item.id}>{item.title}</GuideLink>)}
    </div>}
    <Jump page={page} />
    <Details item={page} />
    {walkthrough}
    {!!page.examples?.length && <>
      <h2 id="examples">{page.examples.length === 1 ? "Example" : "Examples"}</h2>
      {pair
        ? <div className="api-example">
          {sharedNote && <p><Inline>{sharedNote}</Inline></p>}
          <SnippetTabs prefix={id + "-example"} label="Component example" active={variant} onSelect={setVariant}
            tabs={pair.map(({ title, code, language, note, source }) => ({
              label: title!, file: title, language, code,
              after: <>
                {!sharedNote && note && <p><Inline>{note}</Inline></p>}
                {source && <a className="code-source" href={codeLink(source)}>Example source <Icon name="external" /></a>}
              </>,
            }))} />
        </div>
        : page.examples.map((example, i) => <ExampleCode key={i} example={example} />)}
    </>}
    {page.sections.map(block => <section key={block.key} className="entry-group">
      <h2 id={sectionKey(block.key)}>{block.title}</h2>
      {block.summary && <p><Inline>{block.summary}</Inline></p>}
      {block.entries.map(item => <Entry key={item.key} item={item} parent={id} />)}
    </section>)}
    {!!page.shared?.length && <>
      <h2 id="shared-style">Shared styles</h2>
      <ul className="member-list">{page.shared.map(field =>
        <li key={field.id}><GuideLink id={field.id}>{field.name}</GuideLink></li>)}</ul>
    </>}
    <RelatedResources links={page.links} />
  </article>;
}
