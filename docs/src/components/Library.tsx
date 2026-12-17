import { Button } from "@base-ui/react/button";
import { useState, type KeyboardEvent } from "react";
import { examples } from "../generated/library.json";
import { Examples } from "./Examples";
import { Screenshot } from "./Screenshot";
import { Snippet } from "./Snippet";

const steps = [
  {
    image: "closed", action: "Start with Books.",
    result: "The selected folder is closed. Its name appears in the detail pane.",
    alt: "Books selected with a right-pointing disclosure arrow. The filter is empty.",
  },
  {
    image: "expanded", action: "Expand Books.",
    result: "Click the disclosure arrow. Fiction appears below Books and the selection stays on Books.",
    alt: "Books expanded with Fiction indented beneath it. The detail pane still reads Books.",
  },
  {
    image: "selected", action: "Select Fiction.",
    result: "The highlight moves to the child row and the detail pane reads Fiction.",
    alt: "Fiction selected under the open Books folder. The detail pane shows Fiction.",
  },
  {
    image: "filtered", action: "Type “audio” in Filter folders.",
    result: "The filter checks the parent name. Both rows disappear and the saved selection stays in memory.",
    alt: "The toolbar contains audio, the sidebar is empty and the detail pane reads No matching folders.",
  },
  {
    // This capture is byte-for-byte identical to the one before filtering.
    image: "selected", action: "Clear the filter.",
    result: "Books reopens with Fiction selected. The rows have new native IDs.",
    alt: "The filter is empty. Books is expanded and Fiction is selected again.",
  },
];

export function LibrarySteps() {
  const [index, setIndex] = useState(0);
  const last = steps.length - 1;
  function move(event: KeyboardEvent<HTMLDivElement>) {
    if (event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
    switch (event.key) {
      case "ArrowLeft": setIndex(Math.max(0, index - 1)); break;
      case "ArrowRight": setIndex(Math.min(last, index + 1)); break;
      case "Home": setIndex(0); break;
      case "End": setIndex(last); break;
      default: return;
    }
    event.preventDefault();
  }

  return <div className="library-steps" role="group" aria-label="Library on macOS">
    <div aria-live="polite" aria-atomic="true">
      {steps.map(({ image, action, result, alt }, i) =>
        <div key={action} className="library-frame" hidden={i !== index}
          role="group" aria-label={`Step ${i + 1} of ${steps.length}`}>
          <Screenshot name={`Library, step ${i + 1}`} file={`library-${image}.png`}
            width={1440} height={880} alt={alt} />
          <p className="library-caption"><strong>{action}</strong> {result}</p>
        </div>
      )}
    </div>
    <div className="library-controls" role="group" aria-label="Walkthrough controls" onKeyDown={move}>
      <Button disabled={index === 0} focusableWhenDisabled
        onClick={() => setIndex(Math.max(0, index - 1))}>Previous</Button>
      <span>{index + 1} of {steps.length}</span>
      <Button onClick={() => setIndex(index === last ? 0 : index + 1)}>
        {index === last ? "Replay" : "Next"}
      </Button>
    </div>
  </div>;
}

export function LibraryExamples({ name = "Library", section = "library-code" }: {
  name?: string; section?: string;
}) {
  return <>
    <p>From the SDK checkout root, open the example in a native window.</p>
    <Examples name={name} section={section} items={examples.map(({ file, code }) => ({
      code: `bun run dev ${file === "Solid.tsx" ? "--solid " : ""}docs/library/${file}`,
      after: <>
        <p>Edit <a href={`https://github.com/851-labs/foreign-views/blob/main/docs/library/${file}`}><code>docs/library/{file}</code></a> to try your changes.</p>
        <Snippet file={file}>{code}</Snippet>
      </>,
    }))} />
  </>;
}
