import { createContext, useCallback, useRef, useState, type ReactNode } from "react";
import { appGroups } from "../apps-data";
import { guideGroups, type sectionFor } from "../guides";
import { groups } from "../reference/groups";
import { home } from "../site";

export type Section = ReturnType<typeof sectionFor>;
export const starts: Record<Section, string> = { Guides: home, Reference: groups[0].id, Examples: "apps" };

// Keep choices for this reader only. Both TanStack routes and the standalone
// reader share this lifetime, including Back/Forward and mobile drawer remounts.
function useSession() {
  const [locations, setLocations] = useState(starts);
  const [renderer, setRenderer] = useState("appkit");
  const [runtime, setRuntime] = useState(0);
  const [expanded, setExpanded] = useState(() =>
    new Set([...Array.from(guideGroups.keys()).slice(0, 3), ...appGroups.keys()]));
  const previous = useRef<string | undefined>(undefined);
  const toggle = useCallback((group: string, open: boolean) => {
    setExpanded(current => {
      if (current.has(group) === open) return current;
      const next = new Set(current);
      if (open) next.add(group);
      else next.delete(group);
      return next;
    });
  }, []);
  const remember = useCallback((section: Section, id: string) => {
    setLocations(current => current[section] === id ? current : { ...current, [section]: id });
  }, []);
  return { locations, remember, expanded, toggle, renderer, setRenderer, runtime, setRuntime, previous };
}

export const Reading = createContext<ReturnType<typeof useSession>>(null!);

export function ReadingSession({ children }: { children: ReactNode }) {
  return <Reading value={useSession()}>{children}</Reading>;
}
