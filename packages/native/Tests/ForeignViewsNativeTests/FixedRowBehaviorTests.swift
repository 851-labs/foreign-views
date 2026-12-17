#if !FV_OMIT_LIST
import SwiftUI
import Testing
@testable import ForeignViewsNative

@MainActor struct FixedRowBehaviorTests {
    @Test func changingFromLocalRowsToWorkerPagesPublishesTheCurrentViewport() async throws {
        _ = NSApplication.shared
        let rows = (1...192).map { id in
            Element(id: UInt32(id), kind: .text, props: Props(text: "Row \(id)")) { _,_,_,_,_,_ in }
        }
        var requests: [Page] = []
        let list = Element(id: 200, kind: .list) { id, event, first, count, _, _ in
            #expect(id == 200 && event == EventID.range.rawValue)
            requests.append(Page(first: Int(first), count: Int(count)))
        }
        let bounds = NSRect(x: 0, y: 0, width: 320, height: 400)
        let window = WindowPresentation.hiddenWindow(rect: bounds, style: .borderless)
        window.isReleasedWhenClosed = false
        defer { window.close() }
        let host = NSHostingView(rootView: NativeView(element: list))
        host.safeAreaRegions = []
        window.contentView = host
        window.setContentSize(bounds.size)
        func layout() async {
            for _ in 0..<5 {
                window.layoutIfNeeded()
                host.layoutSubtreeIfNeeded()
                await Task.yield()
            }
        }
        // An empty host has no range to request until a worker owns the page.
        await layout()
        #expect(requests.isEmpty)
        list.props = Props(indicator: false, rowHeight: 20, itemCount: rows.count)
        list.children = rows
        await layout()
        #expect(requests.isEmpty)

        list.children = Array(rows.prefix(68))
        list.props.first = 0
        await layout()
        #expect(requests.last == Page(first: 0, count: 68))
        window.setContentSize(NSSize(width: 320, height: 500))
        await layout()
        #expect(requests.last == Page(first: 0, count: 73))

        let delivered = requests.count
        list.props.first = nil
        list.children = rows
        await layout()
        window.setContentSize(bounds.size)
        await layout()
        #expect(requests.count == delivered)
        #expect(!window.isVisible && !window.isKeyWindow)
    }
}
#endif
