import { HeadContent, Outlet, Scripts, createRootRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { ReadingSession } from "../components/ReadingSession";
import { media } from "../generated/assets";
import sheet from "../../styles.css?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "color-scheme", content: "light dark" },
    ],
    links: [
      { rel: "icon", type: "image/png", sizes: "16x16", href: media("fold-rounded-16.png") },
      { rel: "icon", type: "image/png", sizes: "32x32", href: media("fold-rounded-32.png") },
      { rel: "preload", as: "font", type: "font/woff2", crossOrigin: "anonymous", href: "/fonts/InterVariable.woff2" },
      { rel: "stylesheet", href: sheet },
    ],
  }),
  shellComponent: Document,
  component: () => <ReadingSession><Outlet /></ReadingSession>,
  notFoundComponent: () => <main className="missing"><h1>Page not found</h1><a href="/">Back to Foreign Views</a></main>,
});

function Document({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head><HeadContent /></head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
