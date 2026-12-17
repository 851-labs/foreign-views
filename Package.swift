// swift-tools-version: 6.2
import PackageDescription

// Public SwiftPM entry point. The development package under packages/native/ also
// builds the dynamic Bun host and runs the cross-language fixture tests.
let sources = "packages/native/Sources"
let package = Package(
    name: "ForeignViews",
    platforms: [.macOS(.v26)],
    products: [
        .library(name: "ForeignViewsModules", targets: ["ForeignViewsModules"]),
        .library(name: "ForeignViewsEmbedded", targets: ["ForeignViewsEmbedded"]),
    ],
    targets: [
        .target(name: "ForeignViewsModules", path: "\(sources)/ForeignViewsModules"),
        .target(name: "ForeignViewsNative", dependencies: ["ForeignViewsModules"],
                path: "\(sources)/ForeignViewsNative"),
        .target(name: "ForeignViewsEmbedded", dependencies: ["ForeignViewsNative", "ForeignViewsModules"],
                path: "\(sources)/ForeignViewsEmbedded"),
    ]
)
