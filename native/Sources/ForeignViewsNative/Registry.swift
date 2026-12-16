import AppKit
import SwiftUI
import ForeignViewsModules

extension NativeContext {
    convenience init(_ element: Element) {
        self.init(mounted: { [weak element] in element?.live == true }, bindings: element.recipe?.bindings) { [weak element] text, revision in
            element?.emit(.native, 0, Double(revision), text: text)
        }
    }
}

// The type is erased only here. Both closures come from the same registration.
// The packet reader forbids replacing the factory of an existing handle.
@MainActor struct NativeRecipe {
    enum Implementation {
        case appKit(create: (NativeContext) -> any NativeObject, update: (any NativeObject) -> Void)
        case swiftUI((NativeContext, NativeChildren) -> AnyView)
    }
    let state: Any
    let implementation: Implementation
    let acceptsChildren: Bool
    var isController = false
    var slotNames: [String] = []
    var bindings: NativeBindingBatch?
    typealias Operation = @MainActor (any NativeObject) -> Void
    var prepareCommand: ((Data) throws -> Operation)?

    func validateSlots(_ children: [Element]) throws {
        guard !slotNames.isEmpty else { return }
        guard children.count == slotNames.count, zip(slotNames, children).allSatisfy({ name, child in
            (child.recipe?.state as? SlotGroup.Options)?.name == name
        }) else { throw WireError.invalid("missing, repeated or misordered native slots") }
    }
}

struct NativeCapability: Encodable {
    let name: String
    let kind: String
    let children: Bool
    let contract: String?
}

@MainActor final class NativeRegistry: NativeRegistrar {
    private typealias Prepare = (Data, Data?, NativeRecipe?) throws -> NativeRecipe
    private var factories: [String: Prepare] = [:]
    private var services: [String: any NativeService.Type] = [:]
    private var metadata: [String: NativeCapability] = [:]
    var capabilities: [NativeCapability] { metadata.values.sorted { $0.name < $1.name } }

    static func installed() throws -> NativeRegistry {
        let registry = NativeRegistry()
        try BuiltinModules.install(in: registry)
        try LinkedModules.install(in: registry)
        return registry
    }

    private func declare(_ name: String, _ kind: String, _ children: Bool, _ contract: String?) throws {
        guard name.wholeMatch(of: /[a-zA-Z][A-Za-z0-9_.-]{0,119}@[1-9][0-9]{0,5}/) != nil,
              metadata[name] == nil else { throw WireError.invalid("invalid or duplicate native type " + name) }
        metadata[name] = NativeCapability(name: name, kind: kind, children: children, contract: contract)
    }

    func registerService<S: NativeService>(_ name: String, _ type: S.Type, contract: String) throws {
        guard contract.wholeMatch(of: /[0-9a-f]{32}/) != nil else { throw WireError.invalid("invalid service contract") }
        try declare(name, "service", false, contract)
        services[name] = type
    }

    func service(_ name: String, contract: String) throws -> any NativeService.Type {
        guard let service = services[name], metadata[name]?.contract == contract else {
            throw WireError.invalid("missing or incompatible service " + name)
        }
        return service
    }

    private func add(_ name: String, _ kind: String, _ children: Bool, _ contract: String?, make: @escaping Prepare) throws {
        try declare(name, kind, children, contract)
        factories[name] = make
    }

    func register<C: NativeComponent>(_ name: String, _ type: C.Type, contract: String? = nil,
                                      acceptsChildren: Bool? = nil) throws {
        guard !(C.self is any NativeControllerComponent.Type) else {
            throw WireError.invalid("use registerController for " + name)
        }
        try registerAppKit(name, type, contract: contract, acceptsChildren: acceptsChildren, controller: false)
    }

    func registerController<C: NativeControllerComponent>(_ name: String, _ type: C.Type, contract: String? = nil) throws {
        try registerAppKit(name, type, contract: contract, acceptsChildren: false, controller: true)
    }

    private func registerAppKit<C: NativeComponent>(_ name: String, _ type: C.Type, contract: String?,
                                                    acceptsChildren: Bool?, controller: Bool) throws {
        if let acceptsChildren, acceptsChildren != C.acceptsChildren {
            throw WireError.invalid("child support differs for " + name)
        }
        try add(name, controller ? "controller" : "appkit", C.acceptsChildren, contract) { config, data, previous in
            let options = try JSONDecoder().decode(C.Options.self, from: config)
            try checkNativeValue(options)
            let state = try C.prepare(options, data: data, previous: previous?.state as? C.State)
            let implementation = NativeRecipe.Implementation.appKit(
                create: { C(context: $0) }, update: { ($0 as! C).update(state) })
            var recipe = NativeRecipe(state: state, implementation: implementation, acceptsChildren: C.acceptsChildren)
            recipe.isController = controller
            recipe.bindings = try NativeBindingBatch.prepare(C.bindings(options), previous: previous?.bindings)
            if C.Command.self != NoNativeCommand.self {
                recipe.prepareCommand = { data in
                    let command = try JSONDecoder().decode(C.Command.self, from: data)
                    return { ($0 as! C).perform(command) }
                }
            }
            return recipe
        }
    }

    func registerSwiftUI<C: NativeSwiftComponent>(_ name: String, _ type: C.Type, contract: String? = nil) throws {
        guard C.slotNames.isEmpty || (C.acceptsChildren && C.slotNames.count <= 64 &&
              Set(C.slotNames).count == C.slotNames.count) else { throw WireError.invalid("invalid slot names") }
        try add(name, "swiftui", C.acceptsChildren, contract) { config, data, previous in
            guard data == nil else { throw NativeModuleError.unexpectedData }
            let options = try JSONDecoder().decode(C.Options.self, from: config)
            try checkNativeValue(options)
            let implementation = NativeRecipe.Implementation.swiftUI { context, children in
                AnyView(C.body(options, context: context, children: children))
            }
            let batch = try NativeBindingBatch.prepare(C.bindings(options), previous: previous?.bindings)
            return NativeRecipe(state: options, implementation: implementation, acceptsChildren: C.acceptsChildren,
                                slotNames: C.slotNames, bindings: batch)
        }
    }

    private struct Stamp: Decodable {
        let contract: String?
        enum CodingKeys: String, CodingKey { case contract = "$contract" }
    }

    func prepare(_ p: Props, previous: NativeRecipe?) throws -> NativeRecipe {
        guard let name = p.nativeType, let make = factories[name] else {
            let hint = p.nativeType?.hasPrefix("appkit.") == true ? ", rebuild with --all-native" : ""
            throw WireError.invalid("unregistered native component " + (p.nativeType ?? "(missing)") + hint)
        }
        guard let config = p.nativeConfig, config.utf8.count <= 4 * 1024 * 1024 else {
            throw WireError.invalid("missing or oversized native configuration")
        }
        let bytes = Data(config.utf8)
        if let stamp = metadata[name]?.contract, try JSONDecoder().decode(Stamp.self, from: bytes).contract != stamp {
            throw WireError.invalid("incompatible component interface " + name)
        }
        let recipe = try make(bytes, p.nativeData, previous)
        if let old = previous?.state as? SlotGroup.Options, (recipe.state as? SlotGroup.Options)?.name != old.name {
            throw WireError.invalid("a mounted slot cannot change its name")
        }
        return recipe
    }
}
