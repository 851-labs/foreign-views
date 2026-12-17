import { useEffect, useRef, useState, type ReactNode } from "react";
import { GuideLink } from "../components/GuideLink";
import { Icon } from "../components/Icon";
import { HighlightedCode, Snippet } from "../components/Snippet";
import { codeLink, fragmentOf } from "../site";
import { groupFor, sectionKey } from "./groups";
import { Inline, Related } from "./Inline";
import { memberId, pageId, type ApiEntry, type ApiPage, type Example } from "./model";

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
  const Tag = nested ? "h4" : "h3";
  return <section className={nested ? "api-entry nested" : "api-entry"} id={fragmentOf(id)}>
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
    {!!item.members?.length && <details className="members">
      <summary>{item.members.length} {item.members.length === 1 ? "member" : "members"} of {item.name}</summary>
      {item.members.map(m => <Entry nested key={m.key} item={m} parent={id} />)}
    </details>}
  </section>;
}

function Jump({ page }: { page: ApiPage }) {
  const items = page.sections.flatMap(s => s.entries);
  const id = pageId(page.path);
  const [query, setQuery] = useState("");
  const [ready, setReady] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => setReady(true), []);
  if (items.length < 2) return null;
  const long = items.length > 15;
  const hits = items.filter(i => i.name.toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="jump">
    {long && <form className="api-filter" role="search" aria-label="Find on this page" hidden={!ready}
      onSubmit={e => { e.preventDefault(); list.current?.querySelector("a")?.click(); }}>
      <Icon name="search" />
      <input type="search" aria-label="Find on this page" placeholder="Find on this page" spellCheck={false}
        autoComplete="off" value={query} onChange={event => setQuery(event.target.value)} />
      <span role="status">{hits.length} of {items.length}</span>
    </form>}
    <ul className={"member-list" + (long ? " scrollable" : "")} aria-label="Jump to a member" ref={list}>
      {hits.map(entry => <li key={entry.key}><GuideLink id={memberId(id, entry.key)}>{entry.name}</GuideLink></li>)}
      {!hits.length && <li>No matches. Try part of a name.</li>}
    </ul>
  </div>;
}

export function ReferencePage({ page, walkthrough }: { page: ApiPage; walkthrough?: ReactNode }) {
  const group = groupFor(page.group);
  const id = pageId(page.path);
  const [variant, setVariant] = useState(0);
  const pair = page.group === "Components" && page.examples?.length === 2;
  return <article className="api-page" id={id}>
    <nav className="crumb" aria-label="Breadcrumb">
      <GuideLink id="api">API reference</GuideLink><span aria-hidden="true">/</span><GuideLink id={group.id}>{group.title}</GuideLink>
    </nav>
    <h1>{page.title}</h1>
    <p><Inline>{page.summary}</Inline></p>
    <div className="context">{page.context?.map(t => <span key={t}>{t}</span>)}
      {page.source && <a className="code-source" href={codeLink(page.source)}>Source <Icon name="external" /></a>}
    </div>
    {pair && <div className="choice" role="group" aria-label="Component renderer">
      {page.examples!.map((ex, i) => <button type="button" key={i} aria-pressed={i === variant}
        onClick={() => setVariant(i)}>{ex.title}</button>)}
    </div>}
    {page.imports?.map((line, i) => <div className="api-variant" data-markdown-label={pair ? page.examples?.[i].title : undefined} key={line} hidden={pair && variant !== i}>
      <Snippet file="Import">{line}</Snippet></div>)}
    <Jump page={page} />
    <Details item={page} />
    {walkthrough}
    {!!page.examples?.length && <>
      <h2 id="examples">{page.examples.length === 1 ? "Example" : "Examples"}</h2>
      {pair && <div className="choice" role="group" aria-label="Example renderer">
        {page.examples.map((ex, i) => <button type="button" key={i} aria-pressed={i === variant}
          onClick={() => setVariant(i)}>{ex.title}</button>)}
      </div>}
      {page.examples.map((example, i) =>
        <div className="api-variant" key={i} hidden={pair && variant !== i}><ExampleCode example={example} /></div>)}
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
    {!!page.links?.length && <><h2>Related resources</h2><Related links={page.links} /></>}
  </article>;
}
