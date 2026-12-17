import { groupFor, sectionKey } from "./groups";
import { pageId, type ReferenceGroup } from "./model";

const swiftModules = (...names: string[]) => names.map(name => "foreign-views-modules/" + name);

function packageTopic(title: string, ...subpaths: string[]) {
  const name = title.toLowerCase();
  const id = pageId(groupFor("Packages").path + "/" + name);
  return { name, title, id, paths: [name, ...subpaths.map(path => name + "/" + path)] };
}

// The sidebar and package catalog share one ordering. The main entry point
// comes first, followed by the public bindings and then supporting tools.
export const packageGroups = [
  { title: "UI packages", packages: [
    packageTopic("SwiftUI", "react", "solid"),
    packageTopic("AppKit", "react", "solid", "dev", "embedded", "testing"),
    packageTopic("Metal", "react", "solid"),
  ] },
  { title: "Renderers & core", packages: [
    packageTopic("React", "embedded", "testing"),
    packageTopic("Solid", "client", "compiler", "dev", "embedded", "jsx-runtime", "jsx-dev-runtime", "testing"),
    packageTopic("Core", "describe", "embedded", "generator", "inspect/client", "source-plugin", "tags", "testing", "watch"),
  ] },
];

// Paths relative to each family. The catalog, breadcrumbs and previous/next
// links share this order. Page names and summaries come from the SDK index.
const topics: Record<ReferenceGroup, Record<string, string[]>> = {
  Components: {
    "Layout": ["v-stack", "h-stack", "z-stack", "spacer", "divider", "scroll-view", "fixed-rows", "style"],
    "Text & images": ["text", "symbol", "image", "linear-gradient", "mesh-gradient"],
    "Controls": ["button", "action", "text-field", "slider", "toggle", "menu"],
    "Window navigation": ["split-view", "split-pane", "toolbar", "toolbar-group", "sidebar", "sidebar-section", "sidebar-item", "sidebar-footer"],
    "Surfaces": ["web-view", "metal-view"],
  },
  AppKit: {
    "Layout": ["ns-stack-view", "ns-split-view", "ns-spacer", "ns-divider"],
    "Text & images": ["ns-text-field", "ns-text-view", "ns-image-view"],
    "Input & actions": ["ns-button", "ns-segmented-control", "ns-search-field", "open-file-button"],
    "Tables & lists": ["ns-table-view", "paged-table-view", "summary-list-view"],
  },
  Packages: Object.fromEntries(packageGroups.flatMap(group => group.packages.map(p => [p.title, p.paths]))),
  Swift: {
    "Host a panel": ["foreign-program", "foreign-view", "foreign-view-error", "embedded-debug", "offscreen-host"]
      .map(name => "foreign-views-embedded/" + name),
    "Register native views": swiftModules("native-registrar", "native-component", "native-controller-component",
      "native-swift-component", "native-object", "native-children"),
    "Handle events & commands": swiftModules("native-context", "native-binding-update", "native-call",
      "native-command-component", "no-native-command"),
    "Expose services": swiftModules("native-service", "native-service-operation", "native-service-failure"),
    "Convert platform values": swiftModules("native-value-adapter", "native-values", "app-kit-color-rgba8",
      "swift-ui-color-rgba8", "unix-milliseconds"),
    "Validate data": swiftModules("native-field-value", "native-budget", "native-module-error"),
  },
  Commands: {
    "Create, run & build": ["project", "checkout"],
    "Verify & maintain the SDK": ["checks", "benchmarks", "docs"],
  },
  Configuration: {
    "Connect native modules": ["foreign-views", "module"],
  },
};

export function topicsFor<T extends { id: string }>(group: ReferenceGroup, pages: readonly T[]) {
  const family = groupFor(group);
  const remaining = new Map(pages.map(page => [page.id, page]));
  const result = Object.entries(topics[group]).map(([title, paths]) => ({
    id: sectionKey(title.toLowerCase().replace(/[^a-z0-9]+/g, "-")),
    title,
    pages: paths.map(path => {
      const id = pageId(family.path + "/" + path);
      const page = remaining.get(id);
      if (!page) throw Error("Unknown or repeated reference page " + id);
      remaining.delete(id);
      return page;
    }),
  }));
  if (remaining.size) throw Error("Uncategorized reference pages " + [...remaining.keys()].join(", "));
  return result;
}

// Enter opens the first match. Prioritize View.set over ModuleView.set, and
// Sidebar over another page that mentions a sidebar in its description.
export function nameRank(name: string, term: string) {
  const title = name.toLowerCase();
  return title === term ? 0 : title.startsWith(term) ? 1 : title.includes(term) ? 2 : 3;
}
