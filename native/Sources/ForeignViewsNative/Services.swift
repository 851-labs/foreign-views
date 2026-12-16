import Foundation
import ForeignViewsModules

/// Services share the existing wakeup and event route, never view handles.
/// Request numbers are monotonic within one window or embedded surface.
@MainActor final class ServiceRequests {
    private var active: [UInt32: Task<Void, Never>] = [:]
    private var latest: UInt32 = 0
    var count: Int { active.count }

    func start(_ id: UInt32, service: any NativeService.Type, input: Data, root: Element) throws {
        guard id > latest, root.live, active.count < 64 else {
            throw WireError.invalid("invalid request ID or too many pending service calls")
        }
        latest = id
        active[id] = Task { [weak self, weak root] in
            defer { self?.active.removeValue(forKey: id) }
            let status: Double
            let result: Data
            do {
                result = try await NativeServiceOperation.perform(service, input: input)
                status = 0
            } catch {
                let failure = error as? NativeServiceFailure ?? NativeServiceFailure("failed", "Native service failed")
                guard let data = try? JSONEncoder().encode(failure), data.count <= NativeServiceOperation.limit else { return }
                result = data
                status = 1
            }
            guard !Task.isCancelled, self != nil, root?.live == true else { return }
            root?.emit(.serviceReply, Double(id), status, text: String(decoding: result, as: UTF8.self))
        }
    }

    // Completion and abort can race. A late cancel is harmless. Count a
    // non-cooperative task against the bound until it actually returns.
    func cancel(_ id: UInt32) { active[id]?.cancel() }

    func dispose() {
        for task in active.values { task.cancel() }
        active.removeAll()
    }
}
