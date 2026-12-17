# Native window navigation

Use `SplitView` as the only root of a Foreign Views window. AppKit manages the unified toolbar, draggable dividers, source list, keyboard navigation, search field and overflow menu. Both the SwiftUI and AppKit window hosts support it. In an embedded panel, the enclosing Swift app owns the window.

```tsx
import { useState } from "react";
import {
  Sidebar, SidebarItem, SidebarSection, SplitPane, SplitView, Toolbar, ToolbarGroup,
} from "@foreign-views/appkit/react";
import { Button, Divider, Menu, Spacer, Text, TextField } from "@foreign-views/swiftui/react";

export const windowOptions = { title: "Library", width: 960, height: 630, minWidth: 620, minHeight: 380 };

export default function Library() {
  const [hidden, hide] = useState(false);
  const [section, select] = useState("Books");
  const [query, search] = useState("");
  return <SplitView fill grow>
    <Toolbar title={section} subtitle="Library">
      <Spacer/>
      <Button label="Toggle Sidebar" icon="sidebar.left" onPress={() => hide(!hidden)}/>
      <Divider/>
      <Spacer/>
      <ToolbarGroup>
        <Button label="Books" icon="books.vertical" onPress={() => select("Books")}/>
        <Button label="Audio" icon="headphones" onPress={() => select("Audio")}/>
      </ToolbarGroup>
      <TextField label="Search" value={query} onChange={search}/>
    </Toolbar>
    <Sidebar width={210} minWidth={160} maxWidth={340} collapsed={hidden} onCollapsedChange={hide}>
      <SidebarSection label="Collections">
        {["Books", "Audio"].map(name =>
          <SidebarItem key={name} label={name} selected={name === section} onPress={() => select(name)}>
            <Menu label="Actions" variant="context">
              <Button label="Open" onPress={() => select(name)}/>
            </Menu>
          </SidebarItem>)}
      </SidebarSection>
    </Sidebar>
    <SplitPane minWidth={300}><Text>{query || section}</Text></SplitPane>
  </SplitView>;
}
```

In Solid, import the navigation components from [`@foreign-views/appkit/solid`](https://foreign-views.lil.tech/api/packages/appkit/solid) and the controls from [`@foreign-views/swiftui/solid`](https://foreign-views.lil.tech/api/packages/swiftui/solid). Use signals for the selected section, search query and sidebar visibility.

With plain TypeScript, use the [constructors](../packages/appkit/src/navigation.ts) from `@foreign-views/appkit` with a child array first and props second. Import the shared button, menu, divider and field declarations from `@foreign-views/swiftui`. AppKit creates their native toolbar representations. [This test](../packages/core/tests/navigation.test.tsx) builds the same layout three ways.

## Layout and interaction

- Add one or more `SplitPane` elements with one content view each. The sidebar is optional and always sits on the leading side. Set `width` on nonfinal columns for initial placement and `minWidth` or `maxWidth` to constrain a drag. Leave space for the final pane. Stable keys preserve native controllers and user adjustments.
- The optional `Toolbar` installs an `NSToolbar` on the window. A `Divider` tracks the next split boundary in order. A `Spacer` is flexible, or a standard fixed gap when given a width. Use `ToolbarGroup` to keep buttons and menus together. AppKit determines the glass appearance and overflow behavior.
- Put one controlled `TextField` in the toolbar to get an `NSSearchToolbarItem`. ⌘F focuses search. Update `value` in `onChange` and handle Return with `onSubmit`. Increment `focusToken` to request focus. Button shortcuts use the usual `cmd+shift+r` syntax.
- `Sidebar` uses an `NSOutlineView` in source-list style. Set `selected` on the current `SidebarItem` and update state in `onPress`. Optional `title` changes the displayed text while `label` identifies the row. Use `badge` for counts, `icon` for SF Symbols and `SidebarFooter` for a single pinned view.
- Nest items for disclosure. Sections start open and nested items start closed. Choose `defaultExpanded` for an initial value or pair `expanded` with `onExpandedChange`. Pair `collapsed` with `onCollapsedChange` to control sidebar visibility.
- A row menu targets the clicked row even if another row is selected. Shift-F10 and the accessibility Show Menu action open the same commands. Use stable row keys so actions stay attached to the intended record.

Release builds use the public imports to decide whether to include these controllers. See [what ships in the app](standalone.md#what-ships-in-the-app) for `--all-native` and size measurements.

[Window tests](../packages/native/Tests/ForeignViewsNativeTests/WindowNavigationTests.swift) exercise real AppKit objects offscreen, including removal, focus and rejected layout changes.
