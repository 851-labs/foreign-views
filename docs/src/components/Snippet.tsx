import { Button } from "@base-ui/react/button";
import { Tabs } from "@base-ui/react/tabs";
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { useHydrated } from "./useHydrated";
import { Icon } from "./Icon";

type Language = "tsx" | "ts" | "swift" | "json" | "sh";
type CodeProps = { children: string; language?: Language };

const keywords = new Set((
  "as async await break case catch class const continue default delete do else enum export extends " +
  "for from function if implements import in instanceof interface keyof let new of private protected " +
  "public readonly return satisfies static switch throw try type typeof var while yield"
).split(" "));
const swiftKeywords = new Set((
  "actor any associatedtype async await as break case catch class continue default defer do else enum extension " +
  "fileprivate final for func guard if import in init inout internal is let mutating nonisolated opaque open " +
  "override private protocol public repeat return self some static struct switch throw throws try typealias var where while"
).split(" "));
const labels: Record<Language, string> = { tsx: "TSX", ts: "TypeScript", swift: "Swift", json: "JSON", sh: "Terminal" };
const literals = /^(?:true|false|null|nil|undefined|NaN|Infinity)$/;
const primitives = /^(?:boolean|string|number|unknown|void|never|bigint|object|any)$/;

function inferLanguage(file?: string): Language {
  if (!file || /^(?:terminal|shell|sh|bash)$/i.test(file) || /\.(?:sh|bash)$/i.test(file)) return "sh";
  if (/\bswift\b/i.test(file)) return "swift";
  if (/\bjson\b/i.test(file)) return "json";
  return /\b(?:ts|typescript)\b/i.test(file) ? "ts" : "tsx";
}

// Work with offsets into the original source. All punctuation and whitespace
// between tokens stay untouched, including in the offline reader and copy UI.
function highlight(source: string, language: Language) {
  const program = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\[\s\S]|[^`\\])*`|<\/?[\w.$:-]+|<\/?>|\/>|=>|[{}>=]|0[xX][\da-fA-F_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?|@?[$A-Za-z_][\w$]*/g;
  const shell = /#[^\n]*|"(?:\\.|[^"\\\n])*"|'[^'\n]*'|\n|&&|\|\||[|;]|[\w-]+(?==)|[^\s"'|;=]+|=/g;
  const jsxText = /<\/?[\w.$:-]+|<\/?>|\{/g;
  const stack: ("code" | "tag" | "text")[] = ["code"];
  const output: ReactNode[] = [];
  let cursor = 0;
  let end = 0;

  function paint(index: number, word: string, kind: string) {
    if (index > end) output.push(source.slice(end, index));
    output.push(<span key={index} className={"tok-" + kind}>{word}</span>);
    end = index + word.length;
  }

  while (cursor < source.length) {
    const mode = stack[stack.length - 1];
    const pattern = language === "sh" ? shell : mode === "text" ? jsxText : program;
    pattern.lastIndex = cursor;
    const match = pattern.exec(source);
    if (!match) break;
    cursor = pattern.lastIndex;
    const word = match[0];
    const at = match.index;
    const next = source[cursor];
    const first = word[0];
    const token = (kind: string) => paint(at, word, kind);

    if (language === "sh") {
      if (first === "#") token("comment");
      else if (first === "'" || first === '"') token("string");
      else if (first === "$" || next === "=" || /^--?[\w-]/.test(word)) token("attribute");
      else if (/^(?:cd|clone|run|install|add|test|build|export|echo|mkdir|cp|mv)$/.test(word)) token("command");
      else if (/^(?:&&|\|\||\||;|=)$/.test(word)) token("operator");
      continue;
    }

    if (language === "tsx" && word === "<>") stack.push("text");
    else if (word === "</>" && mode === "text") stack.pop();
    else if (first === "<") {
      const closing = word[1] === "/";
      const name = word.slice(closing ? 2 : 1);
      if (language === "tsx" && (mode === "text" || !/[\w$]/.test(source[at - 1] ?? ""))) {
        if (!closing) stack.push("tag");
        else if (mode === "text") stack.pop();
        paint(cursor - name.length, name, "tag");
      } else if (/^[A-Z]/.test(name)) paint(cursor - name.length, name, "type");
    } else if (word === ">") {
      if (mode === "tag") stack[stack.length - 1] = "text";
    } else if (word === "/>" && mode === "tag") stack.pop();
    else if (word === "{") stack.push("code");
    else if (word === "}" && stack.length > 1) stack.pop();
    else if (first === "/") token("comment");
    else if (first === '"' || first === "'" || first === "`") token(next === ":" ? "attribute" : "string");
    else if (word === "=" || word === "=>") token("operator");
    else if (mode === "tag") token("attribute");
    else if (/^\d/.test(word) || literals.test(word)) token("literal");
    else if ((language === "swift" ? swiftKeywords : keywords).has(word)) token("keyword");
    else if (/^[A-Z]/.test(word) || primitives.test(word)) token("type");
    else if (next === "(" || next === ":" || first === "@") token("attribute");
    else if (stack.length > 1 && language === "tsx") token("value");
  }
  if (end < source.length) output.push(source.slice(end));
  return output;
}

export function HighlightedCode({ children, language = "ts" }: CodeProps) {
  const contents = useMemo(() => highlight(children, language), [children, language]);
  return <code className="highlight">{contents}</code>;
}

async function copyText(source: string, code: HTMLElement) {
  try {
    await navigator.clipboard.writeText(source);
    return "Copied";
  } catch {
    // Offline and embedded browsers may only allow manual copying.
    const selection = window.getSelection();
    if (!selection || !code.isConnected) return "Copy failed";
    selection.selectAllChildren(code);
    try {
      if (document.execCommand?.("copy")) {
        selection.removeAllRanges();
        return "Copied";
      }
    } catch { /* Leave the source selected for manual copying. */ }
    return "Text selected";
  }
}

type Source = { file?: string; language?: Language; excerpt?: boolean; code: string };
type PreRef = RefObject<HTMLPreElement | null>;

function CopyButton({ label, source, pre }: { label: string; source: string; pre: PreRef }) {
  const [feedback, setFeedback] = useState<{ message: string } | null>(null);
  useEffect(() => setFeedback(null), [source]);
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 1700);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  async function copy() {
    const code = pre.current?.querySelector("code");
    if (!code) return;
    const message = await copyText(source, code);
    if (pre.current?.contains(code)) setFeedback({ message });
  }

  return <Button aria-label={label} title={label} onClick={copy}
    className={feedback ? "copy icon-button feedback" : "copy icon-button"}>
    <Icon name={feedback?.message === "Copied" ? "check" : "copy"} />
    <span role="status" className="feedback-text">{feedback?.message}</span>
  </Button>;
}

function SourceCode({ file, code, language, excerpt, pre }: Source & { pre?: PreRef }) {
  return <pre data-file={file} data-excerpt={excerpt} ref={pre}
    className={language === "sh" && code.includes("\n") ? "multiline" : undefined}>
    <HighlightedCode language={language}>{code}</HighlightedCode>
  </pre>;
}

export function Snippet({ file, excerpt, children, language = inferLanguage(file) }: CodeProps & {
  file?: string;
  excerpt?: boolean;
}) {
  const pre = useRef<HTMLPreElement>(null);
  const shell = language === "sh";
  const title = file || labels[language];
  const label = "Copy " + (shell && !file ? "command" : title);
  return <div className={shell ? "snippet shell" : "snippet"}>
    <div className="filename">
      {shell && <Icon name="terminal" />}
      <span className="file-label" title={title}>{title}</span>
      <CopyButton label={label} source={children} pre={pre} />
    </div>
    <SourceCode file={file} excerpt={excerpt} language={language} code={children} pre={pre} />
  </div>;
}

export type SnippetItem = Source & { after?: ReactNode };

export function SnippetTabs({ label, prefix, section, tabs, active, onSelect }: {
  label: string;
  prefix: string;
  section?: string;
  tabs: (SnippetItem & { label: string; renderer?: string })[];
  active: number;
  onSelect: (index: number) => void;
}) {
  const pre = useRef<HTMLPreElement>(null);
  const ready = useHydrated();
  const selected = tabs[active];
  const renderer = (i: number) => tabs[i].renderer ?? tabs[i].label.toLowerCase();
  const panelId = (i: number) => prefix + "-" + renderer(i);

  // Keep the shareable guide fragments stable across server, browser and offline renders.
  return <Tabs.Root className="snippet-tabs" data-section={section} value={active} onValueChange={onSelect}>
    <div className="filename" data-markdown-ignore="">
      <Tabs.List activateOnFocus aria-label={label}>
        {tabs.map(({ label: name }, i) =>
          <Tabs.Tab key={name} value={i} id={panelId(i) + "-tab"} aria-controls={panelId(i)}
            data-renderer={renderer(i)}>{name}</Tabs.Tab>)}
      </Tabs.List>
      <CopyButton pre={pre} source={selected.code}
        label={"Copy " + selected.label + (selected.file === "Import" ? " import" : " example")} />
    </div>
    {tabs.map(({ label: name, file, language = inferLanguage(file), code, after }, i) =>
      <Tabs.Panel key={name} keepMounted value={i} id={panelId(i)} aria-labelledby={panelId(i) + "-tab"}
        data-markdown-label={name} hidden={ready && i !== active} inert={ready && i !== active}>
        <div className={language === "sh" ? "snippet shell" : "snippet"} data-label={name}>
          <SourceCode file={file} language={language} code={code} pre={i === active ? pre : undefined} />
        </div>
        {after}
      </Tabs.Panel>)}
  </Tabs.Root>;
}
