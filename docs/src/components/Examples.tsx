import { Children, createContext, useContext, type ReactNode } from "react";

const renderers = ["AppKit", "React", "Solid"];
export const Renderer = createContext<{ current: string; select: (anchor: string) => void }>({
  current: "appkit", select: () => {},
});

export function Examples({ name, section, children }: { name: string; section: string; children: ReactNode }) {
  const { current, select } = useContext(Renderer);
  const prefix = name.toLowerCase() + "-";
  const panels = Children.toArray(children);
  if (panels.length !== renderers.length) throw Error("Missing " + name + " example");

  return <div className="variants" data-section={section}>
    <div className="choice" role="group" aria-label={name + " renderer"}>
      {renderers.map(label => {
        const id = label.toLowerCase();
        return <button key={id} type="button" data-renderer={id} aria-controls={prefix + id}
          aria-pressed={id === current} onClick={() => select(prefix + id)}>{label}</button>;
      })}
    </div>
    {renderers.map((label, i) => {
      const id = label.toLowerCase();
      return <div id={prefix + id} key={id} hidden={current !== id}>{panels[i]}</div>;
    })}
  </div>;
}
