import { createFileRoute } from "@tanstack/react-router";
import { Reader, loadPage, pageHead } from "../reader";

export const Route = createFileRoute("/")({
  loader: () => loadPage(""),
  head: pageHead,
  component: () => <Reader guide={Route.useLoaderData()} />,
});
