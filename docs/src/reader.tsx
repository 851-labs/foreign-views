import { lazyRouteComponent, notFound, useLinkProps, useLocation, useNavigate } from "@tanstack/react-router";
import { type GuideLinkProps, LinkComponent } from "./components/GuideLink";
import { Manual } from "./components/Manual";
import { articles } from "./registry";
import { destination, href, pages, routes } from "./navigation";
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
  const options = { hash, resetScroll: !hash };
  return guide === home ? { ...options, to: "/" as const } :
    { ...options, to: "/$" as const, params: { _splat: path } };
}

function SiteLink({ id, ...props }: GuideLinkProps) {
  const link = useLinkProps({ ...target(id), ...props });
  return <a {...link} aria-current={props["aria-current"]} />;
}

export function Reader({ guide }: { guide: string }) {
  const navigate = useNavigate();
  const fragment = useLocation({ select: location => location.hash });
  const hash = fragment && guide.startsWith("api-") ? memberId(guide, fragment) : fragment;
  const Article = views.get(guide)!;
  return <LinkComponent value={SiteLink}>
    <Manual guide={guide} hash={hash} media={media} href={href}
      navigate={(id, replace) => void navigate({ ...target(id), replace })}>
      <Article />
    </Manual>
  </LinkComponent>;
}
