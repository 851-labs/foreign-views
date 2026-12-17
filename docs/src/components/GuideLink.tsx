import { fragmentOf } from "../site";
import { createContext, useContext, type ComponentProps, type ComponentType } from "react";

export type GuideLinkProps = Omit<ComponentProps<"a">, "href"> & { id: string };

// The standalone manual uses ordinary fragments. The site supplies a Router link.
export const LinkComponent = createContext<ComponentType<GuideLinkProps>>(
  ({ id, ...props }) => <a href={"#" + id} {...props} />
);

export function scrollToAnchor(id: string) {
  const target = document.getElementById(fragmentOf(id));
  const section = target?.parentElement?.dataset.section;
  const destination = section ? document.getElementById(section) : target;
  if (!destination) return;
  for (let el = destination.parentElement; el; el = el.parentElement) {
    if (el instanceof HTMLDetailsElement) el.open = true;
  }
  if (destination.localName === "article") window.scrollTo(0, 0);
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
