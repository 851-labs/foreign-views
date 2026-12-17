import { Button } from "@base-ui/react/button";
import { useState } from "react";
import { useHydrated } from "./useHydrated";

export function CounterPreview() {
  const [count, setCount] = useState(0);
  const ready = useHydrated();

  return (
    <section className="counter-preview" aria-label="Interactive counter preview" data-counter-preview="" data-markdown-ignore="">
      <div className="counter-caption">MyCounter</div>
      <div className="counter-controls">
        <output aria-label="Count">{count}</output>
        <Button disabled={!ready} onClick={() => setCount(value => value + 1)}>Add one</Button>
      </div>
    </section>
  );
}
