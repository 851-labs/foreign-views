import { useEffect } from "react";
import { createFileRoute, lazyRouteComponent, notFound, useLinkProps, useLocation } from "@tanstack/react-router";
import { type GuideLinkProps, LinkComponent } from "../components/GuideLink";
import { Manual } from "../components/Manual";
import { guides } from "../guides";
import { destination, href, owner, pages } from "../navigation";
import { home, origin, pathOf } from "../site";
import { media } from "../generated/assets";

const articles = new Map(guides.map(guide => [guide.id, lazyRouteComponent(guide.load)]));

export const Route = createFileRoute("/{-$guide}")({
  loader: async ({ params }) => {
    const guide = params.guide ?? home;
    const article = articles.get(guide);
    if (!article) throw notFound();
    await article.preload?.();
    return guide;
  },
  head: ({ loaderData }) => {
    if (!loaderData) return {};
    const title = guides.find(g => g.id === loaderData)!.title + " · Foreign Views Docs";
    const description = pages.get(loaderData)!.description;
    const url = origin + pathOf(loaderData);
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:url", content: url },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  component: Guide,
});

function target(id: string) {
  const { guide, hash } = destination(id);
  return {
    to: "/{-$guide}" as const,
    params: { guide: guide === home ? undefined : guide },
    hash,
    resetScroll: !hash,
  };
}

function SiteLink({ id, ...props }: GuideLinkProps) {
  const link = useLinkProps({ ...target(id), ...props });
  // The sidebar and scroll-following outline manage separate current items.
  return <a {...link} aria-current={props["aria-current"]} />;
}

function Guide() {
  const guide = Route.useLoaderData();
  const navigate = Route.useNavigate();
  const hash = useLocation({ select: location => location.hash });
  const Article = articles.get(guide)!;

  // Honor bookmarks shared before each guide had its own path.
  useEffect(() => {
    if (owner(hash) && (owner(hash) !== guide || hash === guide)) {
      void navigate({ ...target(hash), replace: true });
    }
  }, [guide, hash, navigate]);

  return <LinkComponent value={SiteLink}>
    <Manual guide={guide} hash={hash} media={media} href={href}
      navigate={(id, replace) => void navigate({ ...target(id), replace })}>
      <Article />
    </Manual>
  </LinkComponent>;
}
