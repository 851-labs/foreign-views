import { GuideLink } from "../components/GuideLink";
import { Snippet } from "../components/Snippet";

export default function Lists() {
  return (
    <article id="lists">
      <h1>Lists &amp; scrolling</h1>
      <p>Keep a track selected as it scrolls out of view, then reorder 10,000 tracks and find the same one again. Choose a scrolling view based on row height and how you load the data.</p>
      <dl>
        <dt>Different heights</dt>
        <dd>Use <GuideLink id="scrollview">ScrollView</GuideLink> for a transcript, settings page or short feed.</dd>
        <dt>Equal heights, data in memory</dt>
        <dd>Use <GuideLink id="windowing">List</GuideLink> for custom rows. For a grid with columns, local filtering and keyboard selection, use <GuideLink id="api-appkit-ns-table-view">NSTableView</GuideLink>.</dd>
        <dt>Data loaded on demand</dt>
        <dd>Give <GuideLink id="api-appkit-paged-table-view">PagedTableView</GuideLink> a range reader. It cancels superseded requests. Try <GuideLink id="native-pages">jumping to the millionth row</GuideLink>.</dd>
      </dl>

      <h2 id="windowing">Select a track in a long list</h2>
      <p>After <GuideLink id="setup">setup</GuideLink>, save <code>Catalog.tsx</code> in the checkout root. The React <GuideLink id="api-packages-swiftui-react--List">List</GuideLink> mounts only a slice of the tracks around the visible rows. The heading always shows the selected track.</p>
      <Snippet file="Catalog.tsx">{`import { useState } from "react";
import { Action, List, Spacer, Symbol, Text, VStack } from "@foreign-views/swiftui/react";

export const windowOptions = { title: "Catalog", width: 380, height: 460 };
const tracks = Array.from({ length: 10_000 }, (_, i) => ({
  id: i, name: "Track " + (i + 1),
}));

export default function Catalog() {
  const [selected, select] = useState(tracks[0]);
  return (
    <VStack spacing={8} top={40}>
      <Text weight="bold">Selected: {selected.name}</Text>
      <List data={tracks} keyOf={track => track.id}
        rowHeight={40} fill grow>
        {track => (
          <Action label={track.name} selected={selected.id === track.id}
            fill insetX={16} onPress={() => select(track)}>
            <Text digits>{track.name}</Text>
            <Spacer />
            {selected.id === track.id && <Symbol icon="checkmark" />}
          </Action>
        )}
      </List>
    </VStack>
  );
}`}</Snippet>
      <Snippet>{`bun run dev Catalog.tsx`}</Snippet>
      <p>Select Track 3, scroll several hundred rows down and come back. The heading stays on Track 3 and the checkmark returns with the row.</p>

      <h2 id="row-state">Keep selection when rows leave the screen</h2>
      <p>The row can unmount when it leaves the rendered range. Keep selection and edits in the parent or a store, keyed by <GuideLink id="api-packages-swiftui-react--ListProps--keyOf">stable record ID</GuideLink>. Change the prop to <code>{`data={tracks.toReversed()}`}</code> and save. Scroll to the end. Track 3 should still be checked, now third from the bottom. If the checkmark sticks to the third row from the top, check whether you saved its index instead of its ID.</p>
      <p>Return one native root per row, including any gap inside <GuideLink id="api-packages-swiftui-react--ListProps--rowHeight"><code>rowHeight</code></GuideLink>. React passes the item and its absolute index. <GuideLink id="api-packages-swiftui-solid--ListProps--children">Solid passes accessors</GuideLink>, so read <code>item().name</code> and <code>index()</code>.</p>
      <p>Use <GuideLink id="api-components-fixed-rows--onRange"><code>FixedRows.onRange</code></GuideLink> if you need to supply the slice yourself. To compare against mounting every row, set <code>{`windowed={false}`}</code> or try <GuideLink id="relay-load">Relay’s Burst mode</GuideLink>.</p>

      <h2 id="paged-records">Jump to a record without loading the whole table</h2>
      <p>Close Catalog and run <code>bun run dev logbook</code> at the checkout root. <GuideLink id="logbook">Logbook</GuideLink> starts with 100,000 local records in an AppKit table. Press <kbd>⇧ ⌘ M</kbd> and click <strong>Last</strong> to jump to row 1,000,000 in a separate <GuideLink id="native-pages">paged table</GuideLink>.</p>
      <p>Check the footer for the number of records actually read. <code>List</code> limits how many views are mounted. A paged table also limits how many records the app has to load. Use <strong>Back to logs</strong> to return to the original table and its selection.</p>

      <h2 id="scrollview">Follow the end of a conversation</h2>
      <p>For messages of different heights, put each bubble directly in a <GuideLink id="api-components-scroll-view">ScrollView</GuideLink>. SwiftUI lays out the rows lazily, while TypeScript mounts every child. Wrapping the entire conversation in one stack gives the scroll view only one child to lay out.</p>
      <p>Set <GuideLink id="api-components-scroll-view--scrollToEnd"><code>scrollToEnd</code></GuideLink> to a numeric token and change it when a new message arrives. Omit the token while the reader browses earlier messages. See <GuideLink id="siri">Siri’s conversation</GuideLink> or <GuideLink id="mail-lists">compare Mail’s two list implementations</GuideLink>.</p>
    </article>
  );
}
