// swift-tools-version: 6.2
import PackageDescription

let package = Package(
    name: "PanelComparison",
    platforms: [.macOS(.v26)],
    dependencies: [.package(name: "ForeignViews", path: "../..")],
    targets: [
        .target(name: "PanelMeasurement", dependencies: [
            .product(name: "ForeignViewsModules", package: "ForeignViews"),
        ], path: "native", exclude: ["module.json"]),
        .executableTarget(name: "SwiftHost", dependencies: [
            .product(name: "ForeignViewsEmbedded", package: "ForeignViews"), "PanelMeasurement",
        ], path: "host"),
    ]
)
