// swift-tools-version: 6.2
import PackageDescription

let package = Package(
    name: "Swatchbook",
    platforms: [.macOS(.v26)],
    dependencies: [.package(name: "ForeignViews", path: "../..")],
    targets: [
        .executableTarget(name: "Swatchbook", dependencies: [
            .product(name: "ForeignViewsEmbedded", package: "ForeignViews"),
        ], path: "src", exclude: ["panels"]),
    ]
)
