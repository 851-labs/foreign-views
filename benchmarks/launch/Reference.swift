import AppKit
#if !APPKIT
import SwiftUI
#endif

let size = NSSize(width: 1280, height: 720)
let minimum = size
let appearance = NSAppearance.Name.aqua
@MainActor let background = NSColor.white

@MainActor func content(_ bounds: NSRect) -> NSView {
    #if APPKIT
    let parent = NSView(frame: bounds)
    let label = NSTextField(labelWithString: "Hello, world!")
    label.font = .systemFont(ofSize: 32)
    label.textColor = .black
    label.translatesAutoresizingMaskIntoConstraints = false
    parent.addSubview(label)
    NSLayoutConstraint.activate([
        label.centerXAnchor.constraint(equalTo: parent.centerXAnchor),
        label.centerYAnchor.constraint(equalTo: parent.centerYAnchor),
    ])
    return parent
    #else
    let host = NSHostingView(rootView: Text(verbatim: "Hello, world!")
        .font(.system(size: 32)).foregroundStyle(.black)
        .frame(maxWidth: .infinity, maxHeight: .infinity).ignoresSafeArea())
    host.safeAreaRegions = []
    return host
    #endif
}
