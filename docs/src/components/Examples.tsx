import { createContext, useContext } from "react";
import { SnippetTabs, type SnippetItem } from "./Snippet";

const renderers = ["AppKit", "React", "Solid"];
export const Renderer = createContext<{ current: string; select: (anchor: string) => void }>({
  current: "appkit", select: () => {},
});

export function Examples({ name, section, items }: { name: string; section: string; items: (SnippetItem & { label?: string })[] }) {
  const { current, select } = useContext(Renderer);
  if (items.length !== renderers.length) throw Error("Missing " + name + " example");
  const prefix = name.toLowerCase();
  return <SnippetTabs label={name + " renderer"} prefix={prefix} section={section}
    tabs={renderers.map((label, i) => ({ label, renderer: label.toLowerCase(), ...items[i] }))}
    active={renderers.findIndex(label => label.toLowerCase() === current)}
    onSelect={i => select(prefix + "-" + renderers[i].toLowerCase())} />;
}
