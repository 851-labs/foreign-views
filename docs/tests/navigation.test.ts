import { expect, test } from "bun:test";
import { load } from "cheerio/slim";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { appGroups, apps } from "../src/apps-data";
import { headingAt, Outline } from "../src/components/Outline";
import { PageLinks } from "../src/components/PageActions";
import { positionFor } from "../src/components/PageNavigation";
import { ReadingSession } from "../src/components/ReadingSession";
import { Sidebar } from "../src/components/Sidebar";
import { guideGroups, sectionFor } from "../src/guides";
import { href, owner, pages } from "../src/navigation";
import { directory, groupFor, groups } from "../src/reference/groups";
import { articles, useHeadings } from "../src/registry";
import { home } from "../src/site";

const inSection = (section: ReturnType<typeof sectionFor>) =>
  [...pages.values()].filter(page => sectionFor(page.id) === section);

function sidebar(page: string, hash = "") {
  const children = createElement(Sidebar, { ...positionFor(page, hash), close() {} });
  return load(renderToStaticMarkup(createElement(ReadingSession, { children })));
}

test("guides and examples expose every link under its heading before hydration", () => {
  for (const [page, hash, groups] of [["shipping", "", guideGroups], ["apps", "mail", appGroups]] as const) {
    const $ = sidebar(page, hash);
    const sections = $("#topics .topic-group").toArray();
    expect(sections.map(node => $(node).children("h2").text())).toEqual([...groups.keys()]);
    expect(sections.map(node => $(node).find("a").toArray().map(a => a.attribs.href)))
      .toEqual([...groups.values()].map(items => items.map(item => "#" + item.id)));
    expect($("#topics a[aria-current=page]").attr("href")).toBe("#" + (hash || page));
    expect($("#topics").find("details, button, h2 svg, [hidden], [aria-expanded]").length).toBe(0);
  }
});

test("package names navigate independently of their entry-point toggles before hydration", () => {
  const $ = sidebar("api-packages-swiftui-solid");
  const name = $('#topics a[href="#api-packages-swiftui"]');
  const disclosure = name.next("details[open]");
  expect(name.text()).toBe("SwiftUI");
  expect(disclosure.children("summary").attr("aria-label")).toBe("SwiftUI entry points");
  expect(disclosure.find("a[aria-current=page]").attr("href")).toBe("#api-packages-swiftui-solid");
});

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

test("guide subheadings are nested under their own section in both outlines", () => {
  const headings = pages.get("embedded")!.headings;
  for (const compact of [false, true]) {
    const $ = load(renderToStaticMarkup(createElement(Outline, { headings, hash: "", compact })));
    const jsx = $('a[href="#embedded-jsx"]');
    expect(jsx.attr("data-level")).toBe("2");
    const entries = jsx.next("ul").find("li > a");
    expect(entries.toArray().map(a => a.attribs.href)).toEqual(["#embedded-react", "#embedded-solid"]);
    expect(entries.first().attr("data-previous-level")).toBe("2");
    expect(entries.last().attr("data-level")).toBe("3");
    expect(entries.find("code").length).toBe(0);
    expect($('a[href="#embedded-lifetime"]').attr("data-previous-level")).toBe("3");
    expect(href("embedded-solid")).toBe("/embedded#embedded-solid");
  }
});

test("only the loaded article supplies symbol headings and its nested member links", async () => {
  const id = "api-packages-swiftui-solid";
  const sections = pages.get(id)!.headings;
  await articles.get(id)!();
  expect(sections.every(section => !section.members && !section.code)).toBe(true);
  function Symbols({ expanded }: { expanded: boolean }) {
    const headings = useHeadings(id, sections);
    return createElement(Outline, {
      hash: "", headings: expanded ? headings.flatMap(h => [h, ...h.members ?? []]) : headings,
    });
  }
  const props = 'a[href="#' + id + '--ListProps"]';
  const member = 'a[href="#' + id + '--ListProps--children"]';
  const closed = load(renderToStaticMarkup(createElement(Symbols, { expanded: false })));
  expect(closed('a[href="#' + id + '--section-types"]').next("ul").find(props).text()).toBe("ListProps");
  expect(closed(props).children("code").text()).toBe("ListProps");
  expect(closed(member).length).toBe(0);
  const open = load(renderToStaticMarkup(createElement(Symbols, { expanded: true })));
  expect(open(props).next("ul").find(member).attr("data-level")).toBe("4");
  expect(open(member).children("code").text()).toBe("children");
  expect(href(id + "--ListProps--children")).toBe("/api/packages/swiftui/solid#ListProps--children");
});

test("scrolling across a long outline finds the last heading above the reading position", () => {
  const stops = Array.from({ length: 512 }, (_, i) => ({ id: String(i), top: 100 + i * 50 }));
  expect(headingAt([], 0)).toBeUndefined();
  expect(headingAt(stops, 0)).toBe("0");
  expect(headingAt(stops, 10099.5)).toBe("199");
  expect(headingAt(stops, 10100)).toBe("200");
  expect(headingAt(stops, 50000)).toBe("511");
});

test("edit links for JSX entry points go to the JSX notes", () => {
  for (const toolkit of ["swiftui", "appkit", "metal"]) {
    for (const renderer of ["react", "solid"]) {
      const guide = `api-packages-${toolkit}-${renderer}`;
      const $ = load(renderToStaticMarkup(createElement(PageLinks, { guide })));
      expect($(".page-links a").first().attr("href")).toEndWith("/docs/scripts/reference/notes/jsx.ts");
    }
  }
});
