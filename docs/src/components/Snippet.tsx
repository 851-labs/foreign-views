import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./Icon";

const tokens = /("[^"\n]*"|\b(?:import|export|function|default|const|from|return|type|if|new|let|async|await|class|struct|var|some)\b|\b(?:0x[\da-f]+|\d[\d_]*(?:\.\d+)?)\b|\b[A-Z][a-zA-Z]*\b)/g;

function highlight(source: string) {
  return source.split(tokens).map((word, index) => {
    if (index % 2 === 0) return word;
    const kind = word.startsWith('"') ? "string" : /^\d/.test(word) ? "number" :
      /^[A-Z]/.test(word) ? "tag" : "keyword";
    return <span className={kind} key={index}>{word}</span>;
  });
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

export function Snippet({ file, children }: { file?: string; children: string }) {
  const code = useRef<HTMLElement>(null);
  const [feedback, setFeedback] = useState<{ message: string } | null>(null);
  const contents = useMemo(() => file ? highlight(children) : children, [file, children]);
  const label = "Copy " + (file || "command");

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 1700);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  async function copy() {
    if (code.current) setFeedback({ message: await copyText(children, code.current) });
  }

  return (
    <div className={file ? "snippet" : "snippet shell"}>
      {file && <div className="filename"><Icon name="code" />{file}</div>}
      <pre data-file={file} className={!file && children.includes("\n") ? "multiline" : undefined}>
        <code ref={code}>{contents}</code>
      </pre>
      <button type="button" aria-label={label} title={label} onClick={copy}
        className={feedback ? "copy icon-button feedback" : "copy icon-button"}>
        <Icon name={feedback?.message === "Copied" ? "check" : "copy"} />
        <span role="status" className="feedback-text">{feedback?.message}</span>
      </button>
    </div>
  );
}
