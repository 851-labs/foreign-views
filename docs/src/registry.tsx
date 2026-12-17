import { guides, type ArticleLoader } from "./guides";
import { loaders } from "./generated/loaders";
import { directory, groups, libraryPage } from "./reference/groups";
import type { ApiPage } from "./reference/model";

export const articles = new Map<string, ArticleLoader>(guides.map(guide => [guide.id, guide.load]));
for (const { id } of [directory, ...groups]) {
  articles.set(id, async () => {
    const { ReferenceIndex } = await import("./reference/Index");
    return { default: () => <ReferenceIndex id={id} /> };
  });
}
for (const [id, load] of Object.entries(loaders)) {
  articles.set(id, async () => {
    const [{ ReferencePage }, data] = await Promise.all([import("./reference/Page"), load()]);
    const demo = id === libraryPage ? await import("./reference/Walkthrough") : null;
    return { default: () => <ReferencePage page={data.default as ApiPage}
      walkthrough={demo && <demo.Walkthrough />} /> };
  });
}
