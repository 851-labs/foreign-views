import AppKit
import ForeignViewsModules
import SwiftUI

/// Keep fragments and conditional content inside their own named group.
enum SlotGroup: NativeSwiftComponent {
    struct Options: Decodable { let name: String }
    static let acceptsChildren = true
    static func body(_ options: Options, context: NativeContext, children: NativeChildren) -> some View { children }
}

@MainActor enum BuiltinModules {
    static func install(in registry: NativeRegistry) throws {
        try registry.registerSwiftUI("foreign.slot@1", SlotGroup.self)
        try registry.register("appkit.stack@1", StackControl.self)
        try registry.register("appkit.split@1", SplitControl.self)
        try registry.register("appkit.spacer@1", SpacerControl.self)
        try registry.register("appkit.divider@1", DividerControl.self)
        try registry.register("appkit.label@1", LabelControl.self)
        try registry.register("appkit.symbol@1", SymbolControl.self)
        try registry.register("appkit.button@1", ButtonControl.self)
        try registry.register("appkit.segments@2", SegmentsControl.self)
        try registry.register("appkit.open@1", OpenControl.self)
        try registry.register("appkit.search@2", SearchControl.self)
        try registry.register("appkit.editor@2", EditorControl.self)
        try registry.register("appkit.table@2", TableControl.self)
        #if !FV_OMIT_SUMMARY_LIST
        try registry.register("appkit.summary-list@1", SummaryList.self)
        #endif
        try registry.register("appkit.paged-table@1", PagedTableControl.self)
    }
}
