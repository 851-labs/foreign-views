import { useLayoutEffect, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { Manual } from "./components/Manual";
import { ReadingSession } from "./components/ReadingSession";
import { articles } from "./registry";
import { owner, pages } from "./navigation";
import { home } from "./site";

// Native scroll restoration runs against the outgoing article. Give each visit
// a key before rendering so that both scroll position and API filters survive Back.
function offlineHistory() {
  const positions: number[] = [];
  const readHash = () => location.hash.slice(1);
  function visit() {
    const entry = positions.push(0) - 1;
    try {
      history.replaceState({ entry }, "");
      history.scrollRestoration = "manual";
    } catch { /* File viewers can restrict history. Fragment links still work. */ }
    return entry;
  }

  let entry = visit();
  let page: { hash: string; restoreY?: number } = { hash: readHash() };
  function subscribe(notify: () => void) {
    function remember() {
      if (page.hash === readHash()) positions[entry] = window.scrollY;
    }
    function changed() {
      const saved: number | undefined = history.state?.entry;
      // Renderer tabs replace the current fragment without moving the reader.
      const restoreY = saved !== undefined && saved !== entry ? positions[saved] : undefined;
      entry = saved !== undefined && saved in positions ? saved : visit();
      page = { hash: readHash(), restoreY };
      notify();
    }
    window.addEventListener("scroll", remember);
    window.addEventListener("hashchange", changed);
    return () => {
      window.removeEventListener("scroll", remember);
      window.removeEventListener("hashchange", changed);
    };
  }
  return { subscribe, current: () => page };
}

function navigate(id: string, replace = false) {
  const hash = "#" + id;
  if (replace) {
    try {
      history.replaceState(history.state, "", hash);
      window.dispatchEvent(new HashChangeEvent("hashchange"));
      return;
    } catch { /* Some file viewers restrict the History API. */ }
  }
  window.location.hash = hash;
}

async function start() {
  const media: Record<string, string> = JSON.parse(document.getElementById("media")!.textContent!);
  const views = new Map(await Promise.all([...articles].map(async ([id, load]) => [id, (await load()).default] as const)));
  const { subscribe, current } = offlineHistory();
  function Offline() {
    const { hash, restoreY } = useSyncExternalStore(subscribe, current);
    const guide = owner(hash) ?? home;
    const Article = views.get(guide)!;
    useLayoutEffect(() => {
      document.title = pages.get(guide)!.title + " · Foreign Views Docs";
      if (restoreY === undefined && (hash === guide || !hash)) window.scrollTo(0, 0);
    }, [guide, hash, restoreY]);

    return <Manual offline guide={guide} hash={hash} navigate={navigate} restoreY={restoreY}
      href={id => "#" + id} media={file => media[file]}>
      <Article />
    </Manual>;
  }
  createRoot(document.getElementById("manual")!).render(<ReadingSession><Offline /></ReadingSession>);
}

void start();
