import { Collapsible } from "@base-ui/react/collapsible";
import type { ReactNode } from "react";
import { useHydrated } from "./useHydrated";
import { Icon } from "./Icon";

export function Disclosure({ className, title, children }: { className: string; title: string; children: ReactNode }) {
  // The prerendered article stays navigable even if scripts are unavailable.
  if (!useHydrated()) return <details className={className}>
    <summary>{title}</summary>
    {children}
  </details>;
  return <Collapsible.Root className={className}>
    <div className="disclosure-heading">
      <Collapsible.Trigger><Icon name="chevron" />{title}</Collapsible.Trigger>
    </div>
    <Collapsible.Panel keepMounted className="disclosure-panel">{children}</Collapsible.Panel>
  </Collapsible.Root>;
}
