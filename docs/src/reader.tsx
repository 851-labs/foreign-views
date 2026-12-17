import { lazyRouteComponent, notFound, useElementScrollRestoration, useLinkProps, useNavigate, useRouterState } from "@tanstack/react-router";
import { type GuideLinkProps, LinkComponent } from "./components/GuideLink";
import { Manual } from "./components/Manual";
import { articles } from "./registry";
import { destination, href, pages, routes } from "./navigation";
import { sectionFor } from "./guides";
import { home, markdownPath, origin, pathOf } from "./site";
import { memberId } from "./reference/model";
import { media } from "./generated/assets";

const views = new Map([...articles].map(([id, load]) => [id, lazyRouteComponent(load)]));

export async function loadPage(path: string) {
  const page = routes.get(path || home);
  if (!page || path === home) throw notFound();
  await views.get(page.id)!.preload?.();
  return page.id;
}

export function pageHead({ loaderData }: { loaderData?: string }) {
  if (!loaderData) return {};
  const page = pages.get(loaderData)!;
  const title = page.title + " · Foreign Views Docs";
  const description = page.description;
  const url = origin + pathOf(page.path);
  return {
    meta: [
      { title }, { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: url },
    ],
    links: [
      { rel: "canonical", href: url },
      { rel: "alternate", type: "text/markdown", href: markdownPath(page.path) },
    ],
  };
}

function target(id: string) {
  const { guide, path, hash } = destination(id);
  return guide === home ? { hash, to: "/" as const } :
    { hash, to: "/$" as const, params: { _splat: path } };
}

function SiteLink({ id, ...props }: GuideLinkProps) {
  const link = useLinkProps({ ...target(id), ...props });
  return <a {...link} aria-current={props["aria-current"]} />;
}

export function Reader({ guide }: { guide: string }) {
  const navigate = useNavigate();
  const path = pathOf(pages.get(guide)!.path);
  // During a route load, the outgoing article is still mounted. Keep its own
  // fragment until the next article is ready, including the last app selection.
  const fragment = useRouterState({ select: ({ location, resolvedLocation }) =>
    (location.pathname === path ? location : resolvedLocation)?.hash ?? "" });
  const hash = fragment && sectionFor(guide) === "Reference" ? memberId(guide, fragment) : fragment;
  // Back to a deep link should restore the reader's position, even if they
  // scrolled away from the original heading before following another link.
  const saved = useElementScrollRestoration({ getElement: () => globalThis.window });
  const Article = views.get(guide)!;
  return <LinkComponent value={SiteLink}>
    <Manual guide={guide} hash={hash} media={media} href={href}
      restoreY={hash ? saved?.scrollY : undefined}
      navigate={(id, replace) => void navigate({ ...target(id), replace, resetScroll: !replace })}>
      <Article />
    </Manual>
  </LinkComponent>;
}
