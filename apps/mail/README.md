# Mail Demo

Mail is an offline three-column inbox with mock accounts. Switch between SwiftUI and AppKit lists without losing your selection. The demo never accesses your mail or sends messages.

![SwiftUI inbox with 145 demo messages and Robin Miller’s Shoreline Platform message selected](screenshots/inbox.png)

## Run

Follow the [setup](../../README.md#set-up-the-sdk), then run this from the repository root.

```sh
bun run start mail
```

For live edits, run `bun run dev mail`. Open a new message, then change the **Demo mailbox** footer in [App.tsx](src/App.tsx) and save.

## Try it

1. Click **Downloading Messages** in the sidebar. Select the second row to open Robin Miller’s **Shoreline Platform** message.
2. Choose **… → Use AppKit List** above the messages. Robin’s message stays open.
3. Archive the message. Click **Undo** to restore it to the inbox and reader.

![Mail with an AppKit message list and the selected message open in the SwiftUI reader](../../docs/media/mail-appkit-window.jpg)

For a second exercise, follow [Sidebars & menus](https://foreign-views.lil.tech/mail#mail-target). Right-click the Work inbox and mark it as read while a Personal message stays open.

## Source

- [App.tsx](src/App.tsx) shares the current selection between both lists and the reader.
- [Mailboxes.tsx](src/Mailboxes.tsx) switches the middle column between SwiftUI and AppKit.
- [model.ts](src/model.ts) applies local edits and tracks undo history.
- [table.ts](src/table.ts) translates native row actions into message edits.
