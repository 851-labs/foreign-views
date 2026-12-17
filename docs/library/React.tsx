import { useState } from "react";
import {
  Sidebar, SidebarItem, SplitPane, SplitView, Text, TextField, Toolbar,
} from "@foreign-views/react";

export const windowOptions = { title: "Library", width: 720, height: 440 };

export default function Library() {
  const [expanded, setExpanded] = useState(false);
  const [selected, select] = useState("Books");
  const [query, setQuery] = useState("");
  const visible = "books".includes(query.trim().toLowerCase());

  return (
    <SplitView>
      <Toolbar title="Library">
        <TextField label="Filter folders" value={query} onChange={setQuery} />
      </Toolbar>
      <Sidebar width={220}>
        {visible && (
          <SidebarItem label="Books" selected={selected === "Books"}
            onPress={() => select("Books")}
            expanded={expanded} onExpandedChange={setExpanded}>
            <SidebarItem label="Fiction" selected={selected === "Fiction"}
              onPress={() => select("Fiction")} />
          </SidebarItem>
        )}
      </Sidebar>
      <SplitPane>
        <Text>{visible ? selected : "No matching folders"}</Text>
      </SplitPane>
    </SplitView>
  );
}
