// Attach the language readers use to a real destination in the generated index.
// Keep symbol names and package qualifiers in the reference catalog.
export const searchAliases: Record<string, string[]> = {
  quickstart: ["get started", "quick start", "quickstart", "setup", "tutorial"],
  "new-project": ["create app", "create an app", "new app", "first app", "starter", "install"],
  counter: ["counter", "add one"],
  architecture: ["architecture"],
  appkit: ["AppKit", "plain TypeScript"],
  react: ["React setup"],
  solid: ["Solid setup"],
  "mail-guide": ["Sidebar", "SidebarItem", "Mail sidebar", "sidebar guide"],
  "mail-target": ["right click", "sidebar right click", "right click a row", "context menu"],
  "keep-folders-open": ["outline view", "keep folders open", "folder disclosure", "NSOutlineView"],
  webview: ["WebView", "web view", "WebKit"],
  metalview: ["MetalView", "metal", "metal view"],
  "embedded-jsx": ["Solid embed", "embed Solid", "React embed", "embed React"],
  refresh: ["HMR", "hot reload"],
  inspector: ["inspect", "inspect app", "guide inspector", "inspector guide"],
  testing: ["headless", "headless tests", "test app"],
  checks: ["check", "local checks"],
  performance: ["slow", "benchmarks", "profiling"],
  shipping: ["release", "release build", "build project", "ship", "shipping", "bundling", "signing"],
  "shipping-runtime": ["--jsc", "JSC", "JavaScriptCore", "release runtime"],
  apps: ["example apps", "sample apps", "demos"],
  // Let the task guide and its working example appear together in reading order.
  mail: ["sidebar right click", "right click a row"],
  swatchbook: ["Solid embed", "embed Solid"],
};
