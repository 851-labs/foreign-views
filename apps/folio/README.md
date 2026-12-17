# Folio

Folio opens *Drift · Ocean Studies*, a six-page illustrated guide. PDFKit renders the pages while a Swift service searches the document and supplies thumbnails to TypeScript.

![Folio showing a copper sea nettle beside six page thumbnails](../../docs/media/folio-window.jpg)

## Run

Follow the [setup](../../README.md#open-a-native-window), then run this from the repository root.

```sh
bun run start folio
```

For live edits, run `bun run dev folio`. Change the **Search document** placeholder in [App.ts](src/App.ts) and save.

## Try it

1. Press ⌘F and search for `current`. Three pages match. Press Return to cycle through the highlighted passages.
2. Press ⌘D to bookmark the current page. Click the bookmark beside the sidebar heading to show just that page.
3. Press ⇧⌘S to save a copy. The copy preserves the original PDF. Bookmarks and highlights stay in the session.

## Source

- [App.ts](src/App.ts) connects toolbar actions and keyboard shortcuts to the reader.
- [Reader.swift](src/native/Reader.swift) controls page navigation and zoom in PDFKit.
- [Index.swift](src/native/Index.swift) searches each PDF on a separate actor and returns match counts by page.
