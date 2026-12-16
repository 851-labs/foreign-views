// swift-tools-version: 6.2
import PackageDescription

// Public SwiftPM entry point. The development package under native/ also
// builds the dynamic Bun host and runs the cross-language fixture tests.
let package = Package(
    name: "ForeignViews",
    platforms: [.macOS(.v26)],
    products: [
        .library(name: "ForeignViewsModules", targets: ["ForeignViewsModules"]),
        .library(name: "ForeignViewsEmbedded", targets: ["ForeignViewsEmbedded"]),
    ],
    targets: [
        .target(name: "ForeignViewsModules", path: "native/Sources/ForeignViewsModules"),
        .target(name: "ForeignViewsNative", dependencies: ["ForeignViewsModules"],
                path: "native/Sources/ForeignViewsNative"),
        .target(name: "ForeignViewsEmbedded", dependencies: ["ForeignViewsNative", "ForeignViewsModules"],
                path: "native/Sources/ForeignViewsEmbedded"),
    ]
)
