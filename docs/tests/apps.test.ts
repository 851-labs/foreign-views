import { expect, test } from "bun:test";
import { readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { load } from "cheerio/slim";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { targets, windowTargets } from "../../tools/cli/targets";
import { apps, facets, findApps } from "../src/apps-data";
import Apps from "../src/guides/apps";

const root = resolve(import.meta.dir, "../..");
const repository = "https://github.com/851-labs/foreign-views/blob/main/";
const $ = load(renderToStaticMarkup(createElement(Apps)));
const results = (filters: Parameters<typeof findApps>[0]) => findApps(filters).map(app => app.key);

test("static finder keeps a usable index without exposing generated control IDs as anchors", () => {
  const finder = $(".app-finder");
  expect(finder.find('form[hidden][role="search"]')).toHaveLength(1);
  expect(finder.find("[id], [aria-controls]")).toHaveLength(0);
  expect(finder.find(".app-gallery a").toArray().map(link => link.attribs.href))
    .toEqual(apps.map(app => "#" + app.id));
});

test("each demo has a static link, a searchable heading, a real source file and a test", () => {
  const directories = readdirSync(resolve(root, "apps"), { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !entry.name.startsWith(".")).map(entry => entry.name).sort();
  expect(directories).toEqual(apps.map(app => app.key).sort());
  expect(directories).toEqual(Object.keys(targets).sort());
  expect($(".app-gallery a")).toHaveLength(directories.length);
  for (const app of apps) {
    const heading = $("#apps > h2#" + app.id);
    expect(heading.text()).toBe(app.name);
    expect($('.app-gallery a[href="#' + app.id + '"]')).toHaveLength(1);
    const detail = heading.next();
    expect(detail.attr("data-example")).toBe(app.key);
    expect(detail.find(".app-links a").eq(0).attr("href")).toBe(repository + "apps/" + app.key + "/" + app.source);
    expect(detail.find(".app-links a").eq(1).attr("href")).toBe(repository + "apps/" + app.test);
    expect(app.test).toMatch(/\/tests\/.+\.test\.tsx?$/);
    expect(detail.find(".app-meta").text()).toContain(app.host);
    expect(detail.find(".app-meta").text()).toContain(app.language);
  }
  for (const link of $('a[href^="https:"]').toArray()) {
    const url = link.attribs.href;
    expect(url.startsWith(repository)).toBe(true);
    expect(statSync(resolve(root, url.slice(repository.length))).isFile()).toBe(true);
  }
  expect($("#mail-appkit").closest("[data-example]").attr("data-example")).toBe("mail");
  expect($("#inspect-demo").next().attr("data-example")).toBe("inspector");
  expect($("#pulse-solid").text()).toContain("Solid");
});

test("launch options match the checkout scripts and supported JavaScriptCore releases", async () => {
  const { scripts } = await Bun.file(resolve(root, "package.json")).json();
  expect(scripts.start).toBe("bun tools/cli/build.ts --open");
  expect(scripts.build).toBe("bun tools/cli/build.ts");
  for (const app of apps) {
    const scriptsForApp = $("#" + app.id).next().find("pre code").toArray().map(code => $(code).text());
    expect(scriptsForApp).toContain("bun run start " + app.key);
    expect(scriptsForApp.includes("bun run build " + app.key + " --jsc --open")).toBe(windowTargets.includes(app.key));
  }
  expect([...windowTargets, "swatchbook"].sort()).toEqual(results({ runtimes: "JavaScriptCore" }).sort());
  expect(results({ runtimes: "Bun" })).toEqual(apps.filter(app => app.key !== "swatchbook").map(app => app.key));
  expect($("#inspect-demo").next().find("pre code").first().text()).toBe("bun run dev pulse --inspect");
});

test("finder combines task words, API names, renderer, runtime and host", () => {
  expect(results({ query: "  sidebarItem  INBOX " })).toEqual(["mail"]);
  expect(results({ query: "swift chart" })[0]).toBe("tidepool");
  expect(results({ query: "pulse", renderers: "Solid" })).toEqual(["pulse-solid"]);
  expect(results({ query: "webview", capabilities: "Metal", runtimes: "JavaScriptCore" })).toEqual(["lumen"]);
  expect(results({ host: "SwiftUI host", renderers: "AppKit" })).toEqual(["swatchbook"]);
  expect(results({ renderers: "React", host: "SwiftUI host", runtimes: "Bun" })).toEqual([]);
  expect(results({ renderers: "Solid", host: "", runtimes: "", capabilities: "" })).toEqual(["pulse-solid", "swatchbook"]);
  expect(results({ query: "   " })).toHaveLength(apps.length);
  for (const [field, { options }] of Object.entries(facets)) {
    for (const value of options) expect(results({ [field]: value }).length).toBeGreaterThan(0);
  }
});
