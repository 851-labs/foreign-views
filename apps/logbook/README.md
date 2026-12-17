# Logbook

Logbook explores 100,000 sample records in an AppKit table built with plain TypeScript. A second table loads pages on demand so you can jump across a million rows.

![Logbook showing all 100,000 sample entries and the selected error in the detail reader](../../docs/media/logbook-window.jpg)

## Run

Follow the [setup](../../README.md#open-a-native-window), then run this from the repository root.

```sh
bun run start logbook
```

For live edits, run `bun run dev logbook`. Rename the **Message** column in [App.ts](src/App.ts) and save.

## Try it

1. Press ⌘F, enter `thumbnail` and choose **Errors**. Select a matching row to read the full record.
2. Press ⇧⌘M and click **Last**. The table jumps to line 1,000,000. The footer shows how many rows and pages it actually read.
3. Choose **Back to logs** to restore your search and selection.

![Logbook at the millionth record with the number of rows read in the footer](../../docs/media/logbook-paged-window.jpg)

## Source

- [App.ts](src/App.ts) connects search and level filters to the AppKit table.
- [model.ts](src/model.ts) generates any sample row from its index.
- [pages.ts](src/pages.ts) handles page requests and jumps to specific line numbers.
