# Swift API reference

The site and offline reader consume `symbols.json` through `swiftPages()`. Portable builds hash `Package.swift` and every Swift source in the two public product directories. Changing a file, adding a new one or renaming it invalidates the snapshot. The site can read and verify these files without Xcode.

From the checkout root, run the portable checks with Bun.

```sh
bun test docs/tests/reference-swift.test.ts
```

## Refresh on macOS

Use Xcode with a Swift toolchain and SDK that support the root Swift package. The following commands use the selected toolchain, build into a fresh temporary directory and leave the app closed.

```sh
bun docs/scripts/reference/swift.ts --check
bun docs/scripts/reference/swift.ts --write
```

Use `--check` to compare regenerated public declarations and type-check the examples. Only use `--write` when updating the snapshot. Review the diff, add descriptions to `notes.ts` and give each new type a standalone Swift example in `examples.ts`. Then update the expected inventory in the portable tests and rerun both checks. An unknown member or missing explanation reports the affected name. Both commands compile examples individually with Swift 6 and warnings treated as errors.

## Extraction rules

The debug build includes `EmbeddedDebug`. The extractor visits both public product graphs and their extension graphs, including `ForeignViewsModules@Swift`. It keeps public and open declarations with source locations inside their own target. It drops synthesized members and deduplicates by Swift’s precise identifier. Distinct overloads, protocol requirements and default implementations retain separate links. The six standard-library validation extensions appear under `NativeFieldValue`.

The snapshot records the compiler, deployment target, relative source locations, signatures, constraints and availability. Compiler build numbers are recorded for provenance and ignored when comparing otherwise identical graphs. The source hash uses sorted repository paths and UTF-8 file contents with normalized line endings. The Git revision containing the snapshot identifies the checkout.
