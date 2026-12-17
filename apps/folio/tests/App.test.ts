import { expect, test } from "bun:test";
import { empty, Library, type Saved } from "../src/model";
import type { FolioIndexMatch, FolioIndexPage } from "../src/foreign-views.generated";

type Index = ConstructorParameters<typeof Library>[1];
const book = (id = "guide", length = 6) => ({
  id, title:id, sample:id === "guide", titles:Array.from({length}, (_, i) => "Page " + (i+1)),
});
const at = (index: number, book = "guide") => ({index, book, scale:100, fit:true});
const hit = (index: number) => ({index, occurrences:1});
const previews: Index["thumbnails"] = async ({indices}) => indices.map(index => ({index, preview:"img" + index}));
function reader(index: Partial<Index> = {}, state: Saved = empty()) {
  const lib = new Library(state, { search:async () => [], thumbnails:previews, ...index }, () => {});
  lib.load(book());
  return lib;
}
async function ready(test: () => boolean) {
  for (let i = 0; i < 100 && !test(); i++) await Bun.sleep(2);
  expect(test()).toBe(true);
}

test("bookmarks, filters and page selection are scoped to the open document", () => {
  const lib = reader({}, { ...empty(), page:4, bookmarks:[1] });
  expect(lib.state.page).toBe(4);
  lib.bookmark();
  lib.toggleFilter();
  expect(lib.visible).toEqual([1,4]);
  lib.move(at(1));
  lib.bookmark();
  expect(lib.visible).toEqual([4]);
  lib.load(book("new"));
  expect(lib.state).toEqual(empty());
  lib.move(at(4));
  lib.move(at(6,"new"));
  expect(lib.position).toBeUndefined();
  lib.move(at(3,"new"));
  lib.bookmark();
  lib.load(book());
  expect(lib.state).toEqual(empty());
});

test("late search results cannot replace a newer result or touch the next book", async () => {
  const work: { signal:AbortSignal; done:(hits:FolioIndexMatch[]) => void }[] = [];
  const lib = reader({ search: (_, opts) => new Promise(resolve => work.push({signal:opts!.signal!, done:resolve})) });
  lib.find("cur", 0);
  await ready(() => work.length === 1);
  lib.find("current", 0);
  expect(work[0].signal.aborted).toBe(true);
  await ready(() => work.length === 2);
  work[1].done([hit(0), hit(3)]);
  await ready(() => !lib.finding);
  work[0].done([hit(4)]);
  await Promise.resolve();
  expect(lib.visible).toEqual([0,3]);
  lib.find("current t", 0);
  expect(lib.visible).toEqual([0,3]);
  await ready(() => work.length === 3);
  lib.load(book("new"));
  expect(work[2].signal.aborted).toBe(true);
  work[2].done([hit(2)]);
  await Promise.resolve();
  expect(lib.visible).toEqual([0,1,2,3,4,5]);
});

test("an immediate Return advances after search, subsequent submits wrap and errors clear old hits", async () => {
  const lib = reader({ search: async ({text}) => {
    if (text === "fail") throw Error();
    return [hit(1),hit(4)];
  } });
  const pages: number[] = [];
  function show(index: number) { pages.push(index); lib.move(at(index)); }
  lib.find("jellyfish");
  lib.submit("jellyfish", show);
  await ready(() => !lib.finding);
  lib.submit("jellyfish", show);
  lib.submit("jellyfish", show);
  expect(pages).toEqual([1,4,1]);
  lib.find("fail", 0);
  await ready(() => !lib.finding);
  expect(lib.visible).toEqual([]);
  expect(lib.status).toBe("Search unavailable");
  lib.find("📚".repeat(129));
  expect(lib.finding).toBe(false);
  expect(lib.status).toMatch(/shorter/);
  lib.find("");
  expect(lib.visible).toHaveLength(6);
});

test("a 512 page document requests at most six thumbnails and retains at most 24", async () => {
  let calls = 0;
  const lib = reader({ thumbnails: async request => {
    calls++;
    expect(request.indices.length).toBeLessThanOrEqual(6);
    return previews(request);
  } });
  lib.load(book("long", 512));
  for (let i = 0; i < 86; i++) {
    lib.loadVisiblePreviews();
    lib.loadVisiblePreviews();
    await ready(() => lib.visible.every(index => lib.previews.has(index)));
    expect(lib.previews.size).toBeLessThanOrEqual(24);
    lib.flipGroup(1);
  }
  expect(lib.visible).toEqual([510,511]);
  expect(calls).toBe(86);
  lib.flipGroup(-1);
  lib.loadVisiblePreviews();
  expect(calls).toBe(86);
  lib.move(at(50,"long"));
  expect(lib.visible).toEqual([48,49,50,51,52,53]);
  lib.move(at(511,"long"));
  expect(lib.visible).toEqual([510,511]);
  lib.bookmark();
  lib.toggleFilter();
  expect(lib.visible).toEqual([511]);
  lib.bookmark();
  expect(lib.visible).toEqual([]);
});

test("disposal aborts thumbnails and search even if native work finishes late", async () => {
  const aborted: AbortSignal[] = [];
  const images = Promise.withResolvers<FolioIndexPage[]>();
  const hits = Promise.withResolvers<FolioIndexMatch[]>();
  const lib = reader({
    search(_, opts) { aborted.push(opts!.signal!); return hits.promise; },
    thumbnails(_, opts) { aborted.push(opts!.signal!); return images.promise; },
  });
  lib.loadVisiblePreviews();
  lib.find("nettle", 0);
  await ready(() => aborted.length === 2);
  lib.dispose();
  expect(aborted.every(signal => signal.aborted)).toBe(true);
  images.resolve([{index:1, preview:"late"}]);
  hits.resolve([hit(0)]);
  await Promise.all([images.promise, hits.promise]);
  expect(lib.previews.size).toBe(0);
  expect(lib.results).toBeUndefined();
});

test("an incomplete preview batch does not start an unbounded retry loop", async () => {
  let calls = 0;
  const lib = reader({ thumbnails: async () => { calls++; return []; } });
  lib.loadVisiblePreviews();
  await ready(() => !!lib.status);
  lib.loadVisiblePreviews();
  expect(calls).toBe(1);
  expect(lib.status).toBe("Previews unavailable");
});
