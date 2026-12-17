import { createFileRoute } from "@tanstack/react-router";
import { Reader, loadPage, pageHead } from "../reader";

export const Route = createFileRoute("/$")({
  loader: ({ params }) => loadPage(params._splat ?? ""),
  head: pageHead,
  component: () => <Reader guide={Route.useLoaderData()} />,
});
