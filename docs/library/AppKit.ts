import {
  Sidebar, SidebarItem, SplitPane, SplitView, Toolbar,
} from "@foreign-views/appkit";
import { Text, TextField } from "@foreign-views/swiftui";

export const windowOptions = { title: "Library", width: 720, height: 440 };

export default function Library() {
  let selected = "Books";
  const detail = new Text(selected);
  const fiction = new SidebarItem([], {
    label: "Fiction", selected: false, onPress: () => select("Fiction"),
  });
  const books = new SidebarItem([fiction], {
    label: "Books", selected: true, onPress: () => select("Books"),
    expanded: false,
    onExpandedChange(expanded) { books.set({ expanded }); },
  });
  const sidebar = new Sidebar([books], { width: 220 });

  function select(label: string) {
    selected = label;
    books.set({ selected: label === "Books" });
    fiction.set({ selected: label === "Fiction" });
    detail.setText(label);
  }

  const search = new TextField({
    label: "Filter folders", value: "",
    onChange(value) {
      search.set({ value });
      const visible = "books".includes(value.trim().toLowerCase());
      sidebar.setChildren(visible ? [books] : []);
      detail.setText(visible ? selected : "No matching folders");
    },
  });
  return new SplitView([
    new Toolbar([search], { title: "Library" }),
    sidebar,
    new SplitPane([detail]),
  ]);
}
