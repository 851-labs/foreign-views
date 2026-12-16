import AppKit

@MainActor enum BuiltinModules {
    static func install(in registry: NativeRegistry) throws {
        try registry.register("appkit.stack@1", StackControl.self)
        try registry.register("appkit.split@1", SplitControl.self)
        try registry.register("appkit.spacer@1", SpacerControl.self)
        try registry.register("appkit.divider@1", DividerControl.self)
        try registry.register("appkit.label@1", LabelControl.self)
        try registry.register("appkit.symbol@1", SymbolControl.self)
        try registry.register("appkit.button@1", ButtonControl.self)
        try registry.register("appkit.segments@1", SegmentsControl.self)
        try registry.register("appkit.open@1", OpenControl.self)
        try registry.register("appkit.search@1", SearchControl.self)
        try registry.register("appkit.editor@1", EditorControl.self)
        try registry.register("appkit.table@1", TableControl.self)
    }
}
