// swift-tools-version: 6.2
import PackageDescription

let package = Package(
    name: "native",
    platforms: [.macOS(.v26)],
    products: [.library(name: "GlassNative", type: .dynamic, targets: ["GlassNative"])],
    targets: [.target(name: "GlassNative"), .testTarget(name: "GlassNativeTests", dependencies: ["GlassNative"])]
)
