import { strict as assert } from "node:assert";
import { resolve } from "node:path";
import { createElement } from "react";
import { snapshot } from "@foreign-views/core/testing";
import { mount as mountAppKit } from "@foreign-views/appkit/testing";
import { mount as mountReact } from "@foreign-views/react/testing";
import { mount as mountSolid } from "@foreign-views/solid/testing";
import { compileSolid } from "@foreign-views/solid/compiler";
import AppKit, { windowOptions as appkitWindow } from "./AppKit.ts";
import ReactExample, { windowOptions as reactWindow } from "./React.tsx";

const { app: solidExample } = await compileSolid(resolve(import.meta.dir, "./Solid.tsx"));
assert.deepEqual(appkitWindow, reactWindow);
assert.deepEqual(reactWindow, solidExample.windowOptions);

const apps = [
  mountAppKit(AppKit()),
  mountReact(createElement(ReactExample)),
  mountSolid(() => solidExample.default({})),
];
let steps = 0;
function check(visible: boolean, expanded: boolean, selection: string, filter: string) {
  for (const app of apps) {
    assert.deepEqual(app.errors, []);
    assert.equal(app.control("Filter folders").sent.text, filter);
    assert.deepEqual(app.labels(), [visible ? selection : "No matching folders"]);
    if (visible) {
      assert.equal(app.control("Books").sent.expanded, expanded);
      assert.equal(app.control("Books").sent.selected, selection === "Books");
      assert.equal(app.control("Fiction").sent.selected, selection === "Fiction");
    } else {
      assert.equal(app.nodes("sidebarItem").length, 0);
    }
    assert.deepEqual(snapshot(app.tree.root), snapshot(apps[0].tree.root));
  }
  ++steps;
}
try {
  check(true, false, "Books", "");
  apps.forEach(a => a.send("Books", "toggle", true));
  check(true, true, "Books", "");
  apps.forEach(a => a.send("Fiction", "press"));
  check(true, true, "Fiction", "");
  const oldRows = apps.map(a => a.control("Books"));
  apps.forEach(a => a.send("Filter folders", "text", "audio"));
  check(false, true, "Fiction", "audio");
  apps.forEach((a,i) => a.send(oldRows[i], "toggle", false));
  check(false, true, "Fiction", "audio");
  apps.forEach(a => a.send("Filter folders", "text", ""));
  check(true, true, "Fiction", "");
  apps.forEach((a,i) => assert.notEqual(a.control("Books").id, oldRows[i].id));
  apps.forEach(a => a.send("Filter folders", "text", " BooK "));
  check(true, true, "Fiction", " BooK ");
  apps.forEach(a => a.send("Books", "press"));
  check(true, true, "Books", " BooK ");
  apps.forEach(a => a.send("Books", "toggle", false));
  check(true, false, "Books", " BooK ");
  apps.forEach(a => a.send("Filter folders", "text", "audio"));
  check(false, false, "Books", "audio");
  apps.forEach(a => a.send("Filter folders", "text", ""));
  check(true, false, "Books", "");
  console.log(steps + " headless states validated across AppKit, React, compiled Solid.");
} finally {
  for (const app of apps) {
    app.unmount();
    assert.deepEqual(app.errors, []);
  }
}
