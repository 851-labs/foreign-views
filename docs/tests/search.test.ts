import { expect, test } from "bun:test";
import { ranked, type Section } from "../src/search";

function section(id: string, data: Partial<Section>): Section {
  return { id, title: id, category: "Controls", content: "", terms: [], ...data };
}

const index = [
  section("body", { content: "Lift the button and drag." }),
  section("api", { terms: ["Button"] }),
  section("prefix", { terms: ["buttonStyle"] }),
  section("options", { terms: ["button", "Button"] }),
  section("overview", { category: "" }),
  section("heading", { title: "Button" }),
  section("topic", { title: "Button", category: "" }),
  section("details", { title: "Button styles" }),
];

test("an empty search lists top-level topics in reading order", () => {
  expect(ranked(index, "  ").map(s => s.id)).toEqual(["overview", "topic"]);
});

test("rank titles, repeated API terms, prefixes and body matches", () => {
  expect(ranked(index, " BuTton ").map(s => s.id)).toEqual([
    "topic", "heading", "details", "options", "api", "prefix", "body",
  ]);
});

test("prefer phrases, allow words across fields and keep ties in reading order", () => {
  const sections = [
    section("a", { title: "Button", content: "Other" }),
    section("b", { title: "Buttons" }),
    section("c", { content: "Native controls button" }),
  ];
  expect(ranked(sections, "controls button").map(s => s.id)).toEqual(["c", "a", "b"]);
  expect(ranked(sections, "button  OTHER")).toEqual([sections[0]]);
  expect(ranked(sections, "controls missing")).toEqual([]);
});

test("keep exact symbols ahead of related tasks and recognize typed task phrases", () => {
  const sections = [
    section("body", { content: "How do I right click a row?" }),
    section("guide", { aliases: ["right click", "SidebarItem"] }),
    section("api-components-sidebar-item", { title: "SidebarItem" }),
  ];
  for (const query of ["right click", "right-click", "right‑click", "how do I right click a row?"]) {
    expect(ranked(sections, query)[0]?.id, query).toBe("guide");
  }
  expect(ranked(sections, "SidebarItem").map(s => s.id)).toEqual(["api-components-sidebar-item", "guide"]);
});

test("return one result per declaration and keep explicitly qualified re-exports", () => {
  const source = section("api-packages-core--Options", { title: "Options", category: "@foreign-views/core" });
  const reExport = section("api-packages-react--Options", {
    title: "Options", category: "@foreign-views/react", canonical: source.id,
  });
  const sections = [section("api-packages-react", { title: "@foreign-views/react" }), reExport, source, source];
  expect(ranked(sections, "Options")).toEqual([source]);
  expect(ranked(sections, "react Options")).toEqual([reExport]);
  expect(ranked(sections, "@foreign-views/react#Options")).toEqual([reExport]);
});

test("a package qualifier selects its actual path and ignores incidental mentions", () => {
  const pkg = "@foreign-views/swiftui/react";
  const jsx = section("api-packages-swiftui-react--VStack", { title: "VStack", category: pkg });
  const sections = [
    section("api-packages-swiftui-react", { title: pkg }),
    jsx,
    section("api-packages-react", { title: "@foreign-views/react" }),
    section("api-packages-react--runApp", { title: "runApp", category: "@foreign-views/react", content: "Render a VStack." }),
  ];
  expect(ranked(sections, pkg + " VStack")).toEqual([jsx]);
  expect(ranked(sections, pkg + "#VSta")).toEqual([jsx]);
  expect(ranked(sections, "@foreign-views/swiftui-react.VStack")).toEqual([]);
  expect(ranked(sections, "@foreign-views/react.VStack")).toEqual([]);
});
