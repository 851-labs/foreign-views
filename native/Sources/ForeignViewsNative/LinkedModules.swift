// The default host has no third-party components.
@MainActor enum LinkedModules {
    static func install(in registry: NativeRegistry) throws {}
}
