import { expect, test } from "bun:test";
import { snapshot } from "@foreign-views/core/testing";
import * as ReactAppKit from "@foreign-views/appkit/react";
import * as ReactUI from "@foreign-views/swiftui/react";
import { mount as react } from "@foreign-views/react/testing";
import * as SolidAppKit from "@foreign-views/appkit/solid";
import * as SolidUI from "@foreign-views/swiftui/solid";
import { mount as solid } from "@foreign-views/solid/testing";
import * as A from "@foreign-views/appkit";
import { mount as appkit } from "@foreign-views/appkit/testing";
import * as UI from "@foreign-views/swiftui";

test("React, Solid and plain TypeScript describe the same native window", () => {
  const log: string[] = [];
  const title = { title: "Library", subtitle: "One item" };
  const sidebar = { width: 215, collapsed: false, onCollapsedChange: (v: boolean) => log.push("sidebar " + v) };
  const section = { label: "Favorites", onExpandedChange: (v: boolean) => log.push("section " + v) };
  const row = { label: "Albums", onPress: () => log.push("album"), badge: "1", selected: true };
  const command = { label: "Add", icon: "plus", onPress: () => log.push("add") };
  const search = { label: "Search", value: "", onChange: (s: string) => log.push(s) };

  const apps = [
    react(<ReactAppKit.SplitView>
      <ReactAppKit.Toolbar {...title}>
        <ReactUI.Divider/>
        <ReactAppKit.ToolbarGroup><ReactUI.Button {...command}/></ReactAppKit.ToolbarGroup>
        <ReactUI.TextField {...search}/>
      </ReactAppKit.Toolbar>
      <ReactAppKit.Sidebar {...sidebar}>
        <ReactAppKit.SidebarSection {...section}><ReactAppKit.SidebarItem {...row}/></ReactAppKit.SidebarSection>
        <ReactAppKit.SidebarFooter><ReactUI.Text>Synced</ReactUI.Text></ReactAppKit.SidebarFooter>
      </ReactAppKit.Sidebar>
      <ReactAppKit.SplitPane><ReactUI.Text>Albums</ReactUI.Text></ReactAppKit.SplitPane>
    </ReactAppKit.SplitView>),
    solid(() => SolidAppKit.SplitView({ children: [
      SolidAppKit.Toolbar({ ...title, children: [
        SolidUI.Divider({}), SolidAppKit.ToolbarGroup({ children: SolidUI.Button(command) }), SolidUI.TextField(search),
      ] }),
      SolidAppKit.Sidebar({ ...sidebar, children: [
        SolidAppKit.SidebarSection({ ...section, children: SolidAppKit.SidebarItem(row) }),
        SolidAppKit.SidebarFooter({ children: SolidUI.Text({ children: "Synced" }) }),
      ] }),
      SolidAppKit.SplitPane({ children: SolidUI.Text({ children: "Albums" }) }),
    ] })),
    appkit(new A.SplitView([
      new A.Toolbar([new UI.Divider(), new A.ToolbarGroup([new UI.Button(command)]), new UI.TextField(search)], title),
      new A.Sidebar([new A.SidebarSection([new A.SidebarItem([], row)], section),
        new A.SidebarFooter([new UI.Text("Synced")])], sidebar),
      new A.SplitPane([new UI.Text("Albums")]),
    ])),
  ];
  try {
    const expected = snapshot(apps[0].tree.root);
    for (const app of apps) {
      expect(snapshot(app.tree.root)).toEqual(expected);
      app.send("Add", "press");
      app.send("Search", "text", "Jazz");
      app.send("Albums", "press");
      app.send("Favorites", "toggle", false);
      app.send(app.nodes("sidebar")[0], "toggle", true);
      expect(log.splice(0)).toEqual(["add", "Jazz", "album", "section false", "sidebar true"]);
      expect(app.nodes("sidebar")[0].sent.collapsed).toBe(false);
      expect(app.control("Favorites").sent.expanded).toBeUndefined();
      expect(app.errors).toEqual([]);
    }
  } finally {
    for (const app of apps) app.unmount();
  }
});
