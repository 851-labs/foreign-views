#if !FV_OMIT_LIST
import SwiftUI

// A constant-height row lets us compute the content extent without asking
// SwiftUI to measure thousands of arbitrary subtrees. Quantize scroll updates
// into pages and keep overscan above and below the viewport.
struct Page: Equatable {
    var first: Int
    var count: Int

    init(first: Int = 0, count: Int = 64) {
        self.first = first
        self.count = count
    }

    init(top: CGFloat, height: CGFloat, stride: CGFloat) {
        let block = 16
        first = max(0, Int(max(0,top) / stride) / block * block - block)
        count = max(64, Int(ceil(height / stride)) + block*3)
    }
}

struct FixedRows: View {
    let element: Element
    let props: Props
    @State private var page = Page()

    var body: some View {
        let stride = max(1, props.rowHeight ?? 1)
        let total = props.itemCount ?? 0
        let children = element.children
        let start = min(page.first, max(0, children.count - page.count))
        let end = min(children.count, start + page.count)
        // Supplying "first" means TS has already windowed the array. When
        // omitted all native model nodes stay alive, including offscreen rows.
        let range = props.first == nil ? start..<end : children.indices
        let visible = children[range]
        let top = props.first ?? start
        let remaining = max(0, total - top - visible.count)
        ScrollView(.vertical, showsIndicators: props.indicator ?? true) {
            VStack(spacing: 0) {
                Color.clear.frame(height: CGFloat(top) * stride).accessibilityHidden(true)
                ForEach(visible) { row in
                    NativeView(element: row).frame(height: stride)
                }
                Color.clear.frame(height: CGFloat(remaining) * stride).accessibilityHidden(true)
            }
            .frame(maxWidth: .infinity)
        }
        .onScrollGeometryChange(for: Page.self) { geometry in
            Page(top: geometry.visibleRect.minY, height: geometry.containerSize.height, stride: stride)
        } action: { _, next in
            page = next
            if props.first != nil { element.emit(.range, Double(next.first), Double(next.count)) }
        }
        .onChange(of: props.first == nil) { _, allRows in
            if !allRows { element.emit(.range, Double(page.first), Double(page.count)) }
        }
    }
}
#endif
