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
        .target(name: "ForeignViewsModules"),
        .target(name: "ForeignViewsNative", dependencies: ["ForeignViewsModules"]),
        .target(name: "ForeignViewsEmbedded", dependencies: ["ForeignViewsNative", "ForeignViewsModules"]),
        .testTarget(name: "ForeignViewsEmbeddedTests", dependencies: ["ForeignViewsEmbedded", "ForeignViewsNative", "ForeignViewsModules"]),
        .testTarget(name: "ForeignViewsNativeTests", dependencies: ["ForeignViewsNative", "ForeignViewsModules"]),
    ]
)
