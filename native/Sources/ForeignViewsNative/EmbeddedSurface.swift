import ForeignViewsModules
import SwiftUI

/// This package-only surface shares the same native controls and packet reader
/// as the FFI host. Only the standalone entry can request a window or menus.
@MainActor package final class EmbeddedSurface {
    let tree: Tree
    private let ownsWindow: Bool
    private var opened = false
    package let capabilities: String
    package var version: UInt32 { schemaVersion }
    package var content: some View { NativeView(element: tree.root) }
    package var isMounted: Bool { !tree.root.children.isEmpty }

    package init(ownsWindow: Bool = false,
                 install: @MainActor (any NativeRegistrar) throws -> Void = { _ in },
                 send: @escaping @MainActor (UInt32, UInt32, Double, Double, String) -> Void) throws {
        self.ownsWindow = ownsWindow
        let registry = try NativeRegistry.installed()
        try install(registry)
        capabilities = String(decoding: try JSONEncoder().encode(registry.capabilities), as: UTF8.self)
        tree = Tree(registry: registry, allowsMenus: ownsWindow) { id, kind, first, second, bytes, count in
            let text = bytes.map { String(decoding: UnsafeRawBufferPointer(start: $0, count: Int(count)), as: UTF8.self) } ?? ""
            send(id, kind, first, second, text)
        }
    }

    package func makeWindow(_ json: String, delegate: NSWindowDelegate, close: @escaping () -> Void) throws -> NSWindow {
        guard ownsWindow, !opened, tree.root.live else { throw WireError.invalid("unavailable window") }
        let spec = try WindowSpec.decode(Data(json.utf8))
        opened = true
        return WindowPresentation.make(spec, tree: tree, delegate: delegate, notice: Notice(),
                                       finishLaunching: false, close: close)
    }

    package func show(_ window: NSWindow) { WindowPresentation.show(window) }

    package func apply(_ packet: Data) throws {
        guard tree.root.live, packet.count <= 64 * 1024 * 1024 else {
            throw WireError.invalid("closed surface or oversized packet")
        }
        try packet.withUnsafeBytes { try tree.apply($0) }
    }

    package func dispose() { tree.dispose() }
}
