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
        #if !FV_OMIT_APPKIT_STACK
        try registry.register("appkit.stack@1", StackControl.self)
        #endif
        #if !FV_OMIT_APPKIT_SPLIT
        try registry.register("appkit.split@1", SplitControl.self)
        #endif
        #if !FV_OMIT_APPKIT_SPACER
        try registry.register("appkit.spacer@1", SpacerControl.self)
        #endif
        #if !FV_OMIT_APPKIT_DIVIDER
        try registry.register("appkit.divider@1", DividerControl.self)
        #endif
        #if !FV_OMIT_APPKIT_LABEL
        try registry.register("appkit.label@1", LabelControl.self)
        #endif
        #if !FV_OMIT_APPKIT_SYMBOL
        try registry.register("appkit.symbol@1", SymbolControl.self)
        #endif
        #if !FV_OMIT_APPKIT_BUTTON
        try registry.register("appkit.button@1", ButtonControl.self)
        #endif
        #if !FV_OMIT_APPKIT_SEGMENTS
        try registry.register("appkit.segments@2", SegmentsControl.self)
        #endif
        #if !FV_OMIT_APPKIT_OPEN
        try registry.register("appkit.open@1", OpenControl.self)
        #endif
        #if !FV_OMIT_APPKIT_SEARCH
        try registry.register("appkit.search@2", SearchControl.self)
        #endif
        #if !FV_OMIT_APPKIT_EDITOR
        try registry.register("appkit.editor@2", EditorControl.self)
        #endif
        #if !FV_OMIT_APPKIT_TABLE
        try registry.register("appkit.table@2", TableControl.self)
        #endif
        #if !FV_OMIT_SUMMARY_LIST
        try registry.register("appkit.summary-list@1", SummaryList.self)
        #endif
        #if !FV_OMIT_APPKIT_PAGED_TABLE
        try registry.register("appkit.paged-table@1", PagedTableControl.self)
        #endif
    }
}
