import { expect, test } from "bun:test";
import { apps } from "../src/apps-data";
import { positionFor } from "../src/components/PageNavigation";
import { guideGroups, sectionFor } from "../src/guides";
import { href, owner, pages } from "../src/navigation";
import { directory, groupFor, groups } from "../src/reference/groups";
import { home } from "../src/site";

const inSection = (section: ReturnType<typeof sectionFor>) =>
  [...pages.values()].filter(page => sectionFor(page.id) === section);

test("the sidebar and pager cover every guide once, from the starter through shipping", () => {
  const order = [...guideGroups].flatMap(([group, items]) => items.map(item => [group, item.id]));
  expect(order[0]).toEqual(["Get started", home]);
  expect(order.at(-1)).toEqual(["Ship", "shipping"]);
  expect(guideGroups.get("Frameworks")?.map(item => item.id)).toEqual(["appkit", "react", "solid"]);
  expect(positionFor(home, "").siblings.map(item => item.id)).toEqual(order.map(([, id]) => id));
  expect(inSection("Guides").map(page => [page.group, page.id])).toEqual(order);
});

test("each demo has its own fragment in the examples directory", () => {
  expect(inSection("Examples").map(page => page.id)).toEqual(["apps"]);
  expect(new Set(apps.map(app => app.id)).size).toBe(apps.length);
  for (const { id } of apps) {
    expect(owner(id), id).toBe("apps");
    expect(href(id)).toBe("/apps#" + id);
    expect(positionFor("apps", id).current).toBe(id);
  }
  expect(positionFor("apps", "mail-appkit").current).toBe("mail");
});

test("each reference page links back to its family index and a real topic heading", () => {
  const reference = inSection("Reference").filter(page => page.id !== directory.id);
  const indexes = reference.filter(page => page.group === "Reference");
  const details = reference.filter(page => page.group !== "Reference");
  expect(indexes.map(page => page.id)).toEqual(groups.map(family => family.id));
  expect([...new Set(details.map(page => page.group))].sort()).toEqual(groups.map(family => family.group).sort());
  for (const page of details) {
    const family = groupFor(page.group);
    expect(page.path).toStartWith(family.path + "/");
    const [root, index, topic] = positionFor(page.id, "").trail;
    expect([root.id, index.id], page.path).toEqual([directory.id, family.id]);
    const headings = pages.get(family.id)!.headings;
    expect(headings.some(h => h.id === topic.id && h.title === topic.title), page.path).toBe(true);
  }
});
