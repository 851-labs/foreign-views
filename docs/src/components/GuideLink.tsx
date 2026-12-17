import { flushSync } from "react-dom";
import { fragmentOf } from "../site";
import { createContext, useContext, type ComponentProps, type ComponentType } from "react";

export type GuideLinkProps = Omit<ComponentProps<"a">, "href"> & { id: string };
export const ActiveHash = createContext("");

// The standalone manual uses ordinary fragments. The site supplies a Router link.
export const LinkComponent = createContext<ComponentType<GuideLinkProps>>(
  ({ id, ...props }) => <a href={"#" + id} {...props} />
);

export function scrollToAnchor(id: string, restoreY?: number) {
  const target = document.getElementById(fragmentOf(id));
  const section = target?.parentElement?.dataset.section;
  const destination = section ? document.getElementById(section) : target;
  if (!destination) return;
  // A repeated outline link needn't change the URL. Reveal its heading even
  // if a filter has hidden it since the previous visit.
  const filter = destination.closest("[data-filtered]")?.closest("article")
    ?.querySelector<HTMLFormElement>("form[data-filter-form]");
  if (filter) flushSync(() => filter.reset());
  for (let el = destination.parentElement; el; el = el.parentElement) {
    // Deep links and search can land inside a closed API disclosure.
    if (el.classList.contains("disclosure-panel") && el.hidden) {
      const trigger = el.previousElementSibling?.querySelector("button");
      if (trigger) flushSync(() => trigger.click());
    }
  }
  if (restoreY !== undefined) window.scrollTo(0, restoreY);
  else if (destination.matches("article, h1")) window.scrollTo(0, 0);
  else destination.scrollIntoView({ block: "start" });
  destination.tabIndex = -1;
  destination.focus({ preventScroll: true });
}

export function GuideLink(props: GuideLinkProps) {
  const Link = useContext(LinkComponent);
  return <Link {...props} onClick={event => {
    props.onClick?.(event);
    if (event.defaultPrevented || event.button || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
    // Re-clicking an active outline link does not produce a route change.
    if (event.currentTarget.href === window.location.href) {
      event.preventDefault();
      // Restore focus after a mobile drawer has released its inert main area.
      window.setTimeout(() => scrollToAnchor(props.id));
    }
  }} />;
}
