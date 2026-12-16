import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function Lists() {
  return (
    <article id="lists">
      <h1>Lists &amp; scrolling</h1>
      <p>Use <code>ScrollView</code> for flexible content and <code>List</code> for a long collection of equal-height rows. Both delegate scrolling to SwiftUI. If you need a native data source with reusable cells, see <GuideLink id="native-table">NSTableView</GuideLink>.</p>
      <h2 id="scrollview">ScrollView</h2>
      <p>Children appear in a vertical stack with optional <code>spacing</code> and horizontal <code>align</code>. SwiftUI lays out children lazily by default. Set <code>{`lazy={false}`}</code> for eager layout or <code>{`indicator={false}`}</code> to hide the scroll indicator. The renderer still mounts every child. Set <code>scrollToEnd</code> to a numeric token to start at the bottom. Change the token to scroll to the end after adding a message.</p>
      <h2 id="windowing">Windowed list</h2>
      <p>Give <code>List</code> the full dataset, a stable key function, and a fixed row height. The renderer mounts the visible range plus extra rows on both sides. SwiftUI reports new ranges as you scroll.</p>
      <Snippet file="Catalog.tsx">{`import { Action, List, Text } from "@foreign-views/react";

export const windowOptions = {
  title: "Catalog", width: 360, height: 440,
};

const items = Array.from({ length: 10_000 }, (_, i) => ({
  id: i, name: "Track " + (i + 1),
}));

export default function Catalog() {
  return (
    <List data={items} keyOf={item => item.id}
      rowHeight={40} top={36} fill grow>
      {item => (
        <Action label={item.name} fill insetX={16}
          onPress={() => console.log(item.id)}>
          <Text digits>{item.name}</Text>
        </Action>
      )}
    </List>
  );
}`}</Snippet>
      <p>Return one native root per row. React passes the item and its absolute index. Solid passes accessors, so read <code>item().name</code> and <code>index()</code> in its row function. Set <code>rowHeight</code> to at least one point and include any desired gap in that height.</p>
      <h2 id="row-state">Keeping row state</h2>
      <p>Rows unmount as they leave the rendered range. Store durable state, such as favorite items, in a parent or store keyed by ID. Set <code>{`windowed={false}`}</code> to mount every row and native model node. SwiftUI still draws a visible page of rows.</p>
      <p>See <GuideLink id="relay-load">Relay’s Burst mode</GuideLink> for the performance tradeoff.</p>
    </article>
  );
}
