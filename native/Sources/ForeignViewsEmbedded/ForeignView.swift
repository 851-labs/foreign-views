import Combine
import ForeignViewsNative
import SwiftUI

/// Host one independently mounted TypeScript panel in a SwiftUI scene.
/// Changing the input preserves its UI. Changing the script URL or identity
/// starts a fresh tree. Use .id(retryCount) to retry a failed load.
@MainActor public struct ForeignView<Input: Encodable & Equatable & Sendable, Message: Decodable & Sendable, Failure: View>: View {
    private let program: ForeignProgram<Input, Message>
    private let input: Input
    private let receive: (Message) -> Void
    private let failure: (ForeignViewError) -> Failure

    public init(_ program: ForeignProgram<Input, Message>, input: Input,
                onMessage: @escaping (Message) -> Void,
                @ViewBuilder failure: @escaping (ForeignViewError) -> Failure) {
        self.program = program
        self.input = input
        receive = onMessage
        self.failure = failure
    }

    public init(_ program: ForeignProgram<Input, Message>, input: Input,
                onMessage: @escaping (Message) -> Void) where Failure == Text {
        self.init(program, input: input, onMessage: onMessage) { Text(verbatim: $0.message) }
    }

    public var body: some View {
        Mounted(program: program, input: input, receive: receive, failure: failure)
            .id(program.script)
    }

    private struct Mounted: View {
        let program: ForeignProgram<Input, Message>
        let input: Input
        let receive: (Message) -> Void
        let failure: (ForeignViewError) -> Failure
        @State private var session = PanelSession<Input, Message>()

        var body: some View {
            ZStack {
                if let problem = session.problem { failure(problem) }
                else if let surface = session.surface { surface.content.id(ObjectIdentifier(surface)) }
                else { Color.clear }
            }
            .onReceive(session.messages, perform: receive)
            .onAppear { session.start(program, input: input) }
            .onChange(of: input) { session.update(input) }
            .onDisappear { session.stop() }
        }
    }
}

@MainActor @Observable final class PanelSession<Input: Encodable & Equatable & Sendable, Message: Decodable & Sendable> {
    private(set) var surface: EmbeddedSurface?
    private(set) var problem: ForeignViewError?
    let messages = PassthroughSubject<Message, Never>()
    @ObservationIgnored private var worker: ScriptWorker?
    @ObservationIgnored private var lifetime: UUID?

    isolated deinit {
        worker?.close()
        surface?.dispose()
    }

    private func encode(_ value: Input) throws -> String {
        let data = try JSONEncoder().encode(value)
        guard data.count <= 4 * 1024 * 1024 else { throw ForeignViewError("Panel input exceeds 4 MiB") }
        return String(decoding: data, as: UTF8.self)
    }

    func start(_ program: ForeignProgram<Input, Message>, input: Input) {
        guard lifetime == nil else { return }
        let id = UUID()
        lifetime = id
        problem = nil
        do {
            let initial = try encode(input)
            let target = try EmbeddedSurface(install: program.install) { [weak self] node, kind, first, second, text in
                guard let self, self.lifetime == id else { return }
                self.worker?.event(id: node, kind: kind, first: first, second: second, text: text)
            }
            let runtime = ScriptWorker(accept: { [weak self] data in
                guard let self, self.lifetime == id, let surface = self.surface else { return "The panel closed" }
                do { try surface.apply(data); return "" }
                catch { return "Panel update rejected. " + String(describing: error) }
            }, output: { [weak self] json in
                guard let self, self.lifetime == id else { return }
                do {
                    let message = try JSONDecoder().decode(Message.self, from: Data(json.utf8))
                    self.messages.send(message)
                } catch { self.fail("Panel message does not match the Swift type. " + String(describing: error)) }
            }, failure: { [weak self] message in
                guard let self, self.lifetime == id else { return }
                self.fail(message)
            })
            surface = target
            worker = runtime
            runtime.start(url: program.script, version: target.version, capabilities: target.capabilities, input: initial)
        } catch { fail(error.localizedDescription) }
    }

    func update(_ value: Input) {
        guard let worker else { return }
        do { worker.update(try encode(value)) }
        catch { fail(error.localizedDescription) }
    }

    private func fail(_ reason: String) {
        stop()
        problem = ForeignViewError(reason)
    }

    func stop() {
        lifetime = nil
        worker?.close()
        worker = nil
        surface?.dispose()
        surface = nil
    }
}
