// swift-tools-version: 6.2
import PackageDescription

let package = Package(
    name: "ForeignViewsNative",
    platforms: [.macOS(.v26)],
    products: [.library(name: "ForeignViewsNative", type: .dynamic, targets: ["ForeignViewsNative"])],
    targets: [.target(name: "ForeignViewsNative"), .testTarget(name: "ForeignViewsNativeTests", dependencies: ["ForeignViewsNative"])]
)
