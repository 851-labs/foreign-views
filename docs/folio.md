# Folio

Folio is a TypeScript PDF reader. It joins three parts of the SDK in one window. SwiftUI lays out the sidebar and toolbar. AppKit supplies search, menus and file panels. PDFKit renders the document, selects text and responds to zoom.

![A copper sea nettle in a dark teal PDF with six illustrations in the sidebar](media/folio-window.jpg)

```sh
bun run start folio
```

Open the included *Drift · Ocean Studies*. Press **⌘F**, enter **current** and press Return to move between Sea nettle, Sea anemone and Sea fan. The sidebar shows one result per page. PDFKit highlights matches on the visible page. Press **⌘D** to bookmark it and click the small bookmark beside the sidebar heading to filter the list.

| Action | Shortcut |
| --- | --- |
| Choose a local PDF | ⌘O |
| Save a copy of the current PDF | ⇧⌘S |
| Search | ⌘F |
| Focus the document for arrow and page keys | ⌘L |
| Previous or next page | ⌘[ or ⌘] |
| Toggle the current bookmark | ⌘D |
| Zoom in or out | ⌘= or ⌘− |
| Fit page | ⌘0 |

**Guide** returns to the sample after opening a document. A copy contains the original PDF bytes. Search highlights and bookmarks belong to the current session. Switching documents clears them. Development reload restores the page, bookmarks and search of the built-in guide only.

## Follow a click

1. The [TypeScript view](../apps/folio/src/App.ts) calls `reader.command("show", {book, index})`. Both fields come from the [module declaration](../apps/folio/src/native/module.json).
2. The [controller](../apps/folio/src/native/Reader.swift) checks that this book is still open, then calls `PDFView.go(to:)`. PDFKit can also navigate on its own. Page and scale notifications feed the same `onPosition` callback.
3. The [model](../apps/folio/src/model.ts) updates the selected row, menu states and zoom readout. Unchanged thumbnails stay mounted.

Search uses a [typed service](modules.md#call-a-swift-service). Each document has its own [index actor](../apps/folio/src/native/Index.swift) with a separate PDFKit document. It checks for cancellation between pages and returns just the index and match count for each matching page. The model cancels older requests and discards stale results. The view retains the previous rows until the next search finishes.

The [guide](../apps/folio/src/native/Atlas.swift) draws six [vector illustrations](../apps/folio/src/native/Specimens.swift) locally. Its selectable text and illustrations occupy about 3.1 MB. The PDF and file URL stay in Swift. The view sends the file name, page titles, opaque document ID and position to TypeScript. Six small JPEGs returned by the service produced a 54,114-byte update on the way back to the native image views in a sample run. Forward, bookmark and last-page updates each stayed below 2 KB.

## Boundaries and checks

Folio accepts unlocked PDFs of up to 48 MiB with 1–512 pages. Search uses the PDF text layer, ignores case and diacritics and stops at 256 matches per page. Search terms can contain up to 512 UTF-8 bytes. Image-only PDFs need a text layer for search. Previews arrive in batches of six. The TypeScript cache holds at most 24. File reads, saves, vector generation and indexing run off the main actor. The displayed PDFKit document and its current page highlights run on the main actor.

```sh
bun run dev folio
bun test ./apps/folio
bun run check folio
```

[Model tests](../apps/folio/tests/App.test.ts) exercise a 512-page document, disposal, repeated searches and replies arriving out of order. The [window check](../tools/check/apps/folio.ts) links a [test-only AppKit component](../apps/folio/tests/FolioChecks.swift) to test focus, first and next matches, highlighting, menu equivalents and page navigation in its own window. It uses only the guide. The [release check](../tools/check/release/bundles.ts) waits for the previews after relocating the signed bundle.
