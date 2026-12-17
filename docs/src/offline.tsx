import { useLayoutEffect, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { Manual } from "./components/Manual";
import { articles } from "./registry";
import { owner, pages } from "./navigation";
import { home } from "./site";

function subscribe(notify: () => void) {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
}

function navigate(id: string, replace = false) {
  const hash = "#" + id;
  if (replace) {
    try {
      history.replaceState(null, "", hash);
      window.dispatchEvent(new HashChangeEvent("hashchange"));
      return;
    } catch { /* Some file viewers restrict the History API. */ }
  }
  window.location.hash = hash;
}

async function start() {
  const media: Record<string, string> = JSON.parse(document.getElementById("media")!.textContent!);
  const views = new Map(await Promise.all([...articles].map(async ([id, load]) => [id, (await load()).default] as const)));
  function Offline() {
    const hash = useSyncExternalStore(subscribe, () => location.hash.slice(1));
    const guide = owner(hash) ?? home;
    const Article = views.get(guide)!;
    useLayoutEffect(() => {
      document.title = pages.get(guide)!.title + " · Foreign Views Docs";
      if (hash === guide || !hash) window.scrollTo(0, 0);
    }, [guide, hash]);

    return <Manual offline guide={guide} hash={hash} navigate={navigate}
      href={id => "#" + id} media={file => media[file]}>
      <Article />
    </Manual>;
  }
  createRoot(document.getElementById("manual")!).render(<Offline />);
}

void start();
