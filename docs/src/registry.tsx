import { use } from "react";
import { guides, type ArticleLoader } from "./guides";
import { loaders } from "./generated/loaders";
import { pages, type Heading } from "./navigation";
import { directory, groups, libraryPage, sectionKey } from "./reference/groups";
import { memberId, type ApiEntry, type ApiPage } from "./reference/model";

// The shared navigation only needs section names. Use the article's own
// lazy data for the symbol outline, including the prerendered page.
export function referenceHeadings(id: string, page: ApiPage): Heading[] {
  const groups = new Map(page.sections.map(s => [memberId(id, sectionKey(s.key)), s.entries]));
  function symbol(parent: string, entry: ApiEntry, level: number): Heading {
    const key = memberId(parent, entry.key);
    return { id: key, title: entry.name, level, code: true,
      members: entry.members?.map(child => symbol(key, child, 4)) };
  }
  return pages.get(id)!.headings.flatMap(heading => [
    heading, ...(groups.get(heading.id) ?? []).map(item => symbol(id, item, 3)),
  ]);
}

interface Reference {
  load: () => Promise<ApiPage>;
  headings?: Heading[];
}
const references = new Map<string, Reference>();

export function useHeadings(id: string, sections: Heading[]) {
  const reference = references.get(id);
  // A direct visit can hydrate before the route loader runs in the browser.
  if (reference && !reference.headings) use(reference.load());
  return reference?.headings ?? sections;
}

export const articles = new Map<string, ArticleLoader>(guides.map(guide => [guide.id, guide.load]));
for (const { id } of [directory, ...groups]) {
  articles.set(id, async () => {
    const { ReferenceIndex } = await import("./reference/Index");
    return { default: () => <ReferenceIndex id={id} /> };
  });
}
for (const [id, load] of Object.entries(loaders)) {
  let pending: Promise<ApiPage> | undefined;
  const reference: Reference = {
    load: () => pending ??= load().then(data => {
      const page = data.default as ApiPage;
      reference.headings = referenceHeadings(id, page);
      return page;
    }),
  };
  references.set(id, reference);
  articles.set(id, async () => {
    const [{ ReferencePage }, page] = await Promise.all([import("./reference/Page"), reference.load()]);
    const demo = id === libraryPage ? await import("./reference/Walkthrough") : null;
    return { default: () => <ReferencePage page={page}
      walkthrough={demo && <demo.Walkthrough />} /> };
  });
}
