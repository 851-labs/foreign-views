/** @jsxImportSource @foreign-views/solid */
import { createSignal, Show } from "solid-js";
import { Sidebar, SidebarItem, SplitPane, SplitView, Toolbar } from "@foreign-views/appkit/solid";
import { Text, TextField } from "@foreign-views/swiftui/solid";

export const windowOptions = { title: "Library", width: 720, height: 440 };

export default function Library() {
  const [expanded, setExpanded] = createSignal(false);
  const [selected, select] = createSignal("Books");
  const [query, setQuery] = createSignal("");
  const visible = () => "books".includes(query().trim().toLowerCase());

  return (
    <SplitView>
      <Toolbar title="Library">
        <TextField label="Filter folders" value={query()} onChange={setQuery} />
      </Toolbar>
      <Sidebar width={220}>
        <Show when={visible()}>
          <SidebarItem label="Books" selected={selected() === "Books"}
            onPress={() => select("Books")}
            expanded={expanded()} onExpandedChange={setExpanded}>
            <SidebarItem label="Fiction" selected={selected() === "Fiction"}
              onPress={() => select("Fiction")} />
          </SidebarItem>
        </Show>
      </Sidebar>
      <SplitPane>
        <Text>{visible() ? selected() : "No matching folders"}</Text>
      </SplitPane>
    </SplitView>
  );
}
