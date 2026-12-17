import SwiftUI

// IDs, event kinds and numbers cross the C ABI by value. Text is borrowed
// only for the duration of the callback, including UTF-8 with embedded NULs.
public typealias EventSink = @convention(c) (UInt32, UInt32, Double, Double, UnsafeRawPointer?, UInt32) -> Void

// Each Swift-owned surface has its own route. The C callback is reserved
// for the FFI entry point and scheduler.
typealias ElementSink = @MainActor (UInt32, UInt32, Double, Double, UnsafeRawPointer?, UInt32) -> Void

struct WindowSpec: Decodable {
    let title: String
    let width, height: CGFloat
    let appearance: String?
    let minWidth, minHeight: CGFloat?
    let background: Int?
    let trafficLights: String?
    var host: String? = nil
    #if DEBUG
    var inspect: Bool? = nil
    #endif
}

enum GlassShape: Equatable { case capsule, rect(CGFloat) }

@MainActor @Observable
final class Element: Identifiable {
    nonisolated let id: UInt32
    let kind: Kind
    var props: Props
    var children: [Element]
    @ObservationIgnored var live = true
    @ObservationIgnored var recipe: NativeRecipe?
    @ObservationIgnored var projection: Projection?
    // A SwiftUI parent can defer creating an AppKit descendant until visible.
    @ObservationIgnored var pendingCommands: [NativeRecipe.Operation]?
    #if DEBUG
    @ObservationIgnored var inspecting = false
    @ObservationIgnored var measuredFrame: CGRect?
    #endif
    let sink: ElementSink

    init(id: UInt32, kind: Kind, props: Props = Props(), children: [Element] = [], sink: @escaping ElementSink) {
        self.id = id
        self.kind = kind
        self.props = props
        self.children = children
        self.sink = sink
    }

    func emit(_ event: EventID, _ number: Double = 0, _ second: Double = 0, text: String? = nil) {
        guard live else { return }
        if var text {
            text.withUTF8 { bytes in
                sink(id, event.rawValue, number, second, bytes.baseAddress, UInt32(bytes.count))
            }
        } else {
            sink(id, event.rawValue, number, second, nil, 0)
        }
    }

    func binding<T: Equatable>(_ key: WritableKeyPath<Props, T?>, fallback: T) -> Binding<T> {
        Binding(get: { self.props[keyPath: key] ?? fallback }, set: { value in
            guard self.props[keyPath: key] != value else { return }
            // Echo immediately for native text entry and slider tracking.
            self.props[keyPath: key] = value
            switch value {
            case let text as String: self.emit(.text, text: text)
            case let on as Bool: self.emit(.toggle, on ? 1 : 0)
            case let number as Double: self.emit(.slider, number)
            default: break
            }
        })
    }
}
