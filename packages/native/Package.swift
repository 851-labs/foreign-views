// swift-tools-version: 6.2
import PackageDescription

let package = Package(
    name: "ForeignViewsNative",
    platforms: [.macOS(.v26)],
    products: [
        .library(name: "ForeignViewsNative", type: .dynamic, targets: ["ForeignViewsNative"]),
        .library(name: "ForeignViewsModules", targets: ["ForeignViewsModules"]),
        .library(name: "ForeignViewsEmbedded", targets: ["ForeignViewsEmbedded"]),
    ],
    targets: [
        .target(name: "ForeignViewsModules", path: "src/ForeignViewsModules"),
        .target(name: "ForeignViewsNative", dependencies: ["ForeignViewsModules"],
                path: "src/ForeignViewsNative"),
        .target(name: "ForeignViewsEmbedded", dependencies: ["ForeignViewsNative", "ForeignViewsModules"],
                path: "src/ForeignViewsEmbedded"),
        .testTarget(name: "ForeignViewsEmbeddedTests", dependencies: ["ForeignViewsEmbedded", "ForeignViewsNative", "ForeignViewsModules"]),
        .testTarget(name: "ForeignViewsNativeTests", dependencies: ["ForeignViewsNative", "ForeignViewsModules"]),
    ]
)
