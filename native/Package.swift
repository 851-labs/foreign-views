// swift-tools-version: 6.2
import PackageDescription

let package = Package(
    name: "ForeignViewsNative",
    platforms: [.macOS(.v26)],
    products: [
        .library(name: "ForeignViewsNative", type: .dynamic, targets: ["ForeignViewsNative"]),
        .library(name: "ForeignViewsModules", targets: ["ForeignViewsModules"]),
    ],
    targets: [
        .target(name: "ForeignViewsModules"),
        .target(name: "ForeignViewsNative", dependencies: ["ForeignViewsModules"]),
        .testTarget(name: "ForeignViewsNativeTests", dependencies: ["ForeignViewsNative", "ForeignViewsModules"]),
    ]
)
