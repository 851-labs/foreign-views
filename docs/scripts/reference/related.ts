import { apps, type AppKey } from "../../src/apps-data";
import { lessons } from "../../src/guides";

// Follow the same names and fragment IDs as the guides and examples directories.
export function guideLink(lesson: string, id = lesson) {
  const guide = lessons.find(page => page.id === lesson);
  if (!guide) throw Error("Unknown guide " + lesson);
  return { id, title: guide.title };
}

export function exampleLink(key: AppKey) {
  const app = apps.find(item => item.key === key);
  if (!app) throw Error("Unknown example " + key);
  return { id: app.id, title: app.name };
}
