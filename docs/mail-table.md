# A native summary list from TypeScript

Mail declares its [native toolbar, sidebar and split panes](navigation.md) in TSX. The window keeps the same controls while Mail swaps its middle column between a SwiftUI list and an AppKit table. The [React app](../apps/mail) supplies the data, context actions and selection for both. The SDK ships a reusable two-line summary list backed by NSTableView. A project can import it directly, with no Swift files, module manifest or generated bindings.

![Mail with the AppKit list, its first message highlighted and the SwiftUI reader beside it](media/mail-appkit-window.jpg)

## Try it

Run `bun run dev mail` from the repository root. To open directly in AppKit mode, use `FOREIGN_VIEWS_MAIL_TABLE=1 bun run dev mail`. The standalone demo has the same switch.

1. Click **Downloading Messages** in the sidebar to finish the synthetic sync. The inbox now has 145 messages. Open one.
2. In the column above the messages, open **… → Use AppKit List**. The current message stays open. Click the same item to switch back.
3. In AppKit mode search for `miller` and press Return to focus the results. Arrow keys move the native selection. **… → Focus Message List** also transfers keyboard focus.
4. Scroll away from the selection, then use **… → Show Selected Message**. The table handles this request by ID. Try it again after sorting.
5. Right-click a message to flag it, mark it read, archive it or move it to the trash. Try Undo. Use All Junk for a longer list with 468 messages.
6. Right-click a mailbox in the sidebar. **Open Mailbox** switches folders. **Mark All as Read** applies to the entire mailbox and leaves the current search and reader in place. Use **… → Mark All as Read** above the list to limit the command to search results.

This is a local demo. It uses synthetic accounts and never opens a system mailbox. The original SwiftUI list remains the default while hands-on VoiceOver and Switch Control testing is pending.

## Use the list in another app

Declare the native component once, outside the render function. Use the same adapter from `@foreign-views/solid` for Solid or construct `new SummaryListView(props)` from `@foreign-views/appkit` in plain TypeScript.

```tsx
import { nativeComponent } from "@foreign-views/react";
import { summaryList, packSummaryRows } from "@foreign-views/appkit";

const Issues = nativeComponent(summaryList);
const data = packSummaryRows([{ id: 1, title: "Layout", subtitle: "Update the preview", trailing: "Today" }]);

export default function Board() {
  return <Issues data={data} revision={1} layout={{ fill: true, grow: true }}
    actions={[{ id: "pin", label: "Pin", icon: "pin" }]}
    onSelect={id => console.log("Selected", id)}
    onAction={({ id, action }) => console.log(action, id)} />;
}
```

Use distinct positive integer IDs. Keep a revision and its buffer together until the rows change. Pass `marks={packSummaryMarks([{ id: 1, unread: true, flag: 0xff9500 }])}` to change indicators without replacing the buffer. Menu items accept `ifUnread`, `ifFlagged`, `exceptGroup` and `separatorBefore`. The host checks the original command against the current row when the menu closes.

## Where the work happens

| Part | Responsibility |
| --- | --- |
| [Toolbar](../apps/mail/src/controls.tsx) and [message list](../apps/mail/src/Mailboxes.tsx) | The View Options menu, the current result set and a typed ref to the mounted table. A changed query does not itself replace the native control. |
| [TypeScript data source](../apps/mail/src/table.ts) | Project each visible message to ID, sender, date, subject, folder and account. Retain the previous buffer when those fields are unchanged. Share edit operations across both lists. |
| [SDK declaration](../packages/appkit/src/summary-list.ts) | Type the rows, marks and menu actions. Expose focus and reveal commands, selection and a versioned row action. |
| [AppKit table](../packages/native/src/ForeignViewsNative/SummaryList.swift) | Validate IDs and revisions before changing the view. Supply rows to NSTableView on the main actor, handle keyboard input, and return versioned IDs to the worker. |
| [Reusable cell](../packages/native/src/ForeignViewsNative/SummaryCell.swift) | Draw the two lines, timestamp, flag and unread indicator. Refresh accessibility text and activation when a cell gets a different message. |

The initial buffer contains a UTF-8 JSON array of presentation records. It has no message bodies. A selection changes a small configuration record. Unread and flagged messages use a separate sparse array in that configuration. The native table updates the affected visible cells in place. Scrolling needs no worker callbacks.

A new membership, sort order or changed line creates a fresh data buffer and increases the revision. If two queries produce the same lines in the same order, the table keeps its buffer and scroll offset. A changed result moves to the selected key or to the top. Empty results show the existing SwiftUI empty state. A right-click menu captures the message ID and revision when it opens. Both the native target and worker check identity before processing a delayed event.

## Verify the integration

- `bun test ./apps/mail` exercises the reducer, editor, both lists, revision guards, detached refs and identical mount packets in all three adapters.
- `bun run check mail` mounts the full demo offscreen, changes lists with a message selected, invokes both commands and exercises searches, flags and sorting. It also compiles three small windows using the built-in summary list and checks their shutdown. The smoke test invokes app controls through the local Inspector.
- `FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench mail` opens six pairs of release windows. The [benchmark](../benchmarks/mail/run.ts) uses this SDK list and a separate [measurement view](../benchmarks/mail/native/Probe.swift). It checks partial rows, native keys, the worker round trip and accessibility actions under both hosting modes.
- `FOREIGN_VIEWS_VISIBLE_TESTS=1 bun run bench mail --frames` measures the first message and subsequent highlights from samples of the test window. See [the results and timing boundaries](mail-performance.md).
- Start with the [module guide](modules.md#appkit-lifecycle) to build a different control. A single [versioned event](modules.md#tie-an-event-to-a-snapshot) can carry the key, while a [command](modules.md#native-commands) can request a reveal or focus change.
