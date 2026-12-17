import type { Example } from "../../src/reference/model";

// Each block is a complete Swift source file. Keep imports inside the block so
// the same code can be copied from the offline reader and checked by swiftc.
const sample = (title: string, code: string, note?: string): Example =>
  ({ title, language: "swift", code, ...(note && { note }) });

const label = `import AppKit
import ForeignViewsModules

@MainActor final class StatusLabel: NativeComponent {
    struct Options: Decodable { let text: String }
    private let label = NSTextField(labelWithString: "")
    var view: NSView { label }

    init(context: NativeContext) {}
    func update(_ options: Options) {
        label.stringValue = options.text
    }
}`;

const counter = `import ForeignViewsEmbedded
import SwiftUI

struct Input: Encodable, Equatable, Sendable { let title: String }
struct Edit: Decodable, Sendable { let title: String, count: Int }`;

const fixture = "From the checkout, run `bun run embed packages/core/tests/fixtures/embedded/AppKit.ts Counter.js`. Add `Counter.js` to the host target’s resources and pass its local URL. Press the button to increment the count.";

export const swiftExamples: Record<string, Example> = {
  ForeignProgram: sample("Describe a bundled counter", counter + `

func counter(in bundle: Bundle) -> ForeignProgram<Input, Edit>? {
    guard let url = bundle.url(forResource: "Counter", withExtension: "js")
    else { return nil }
    return ForeignProgram(script: url)
}`, fixture),

  ForeignView: sample("Keep the counter mounted when its title changes", counter + `

struct CounterPanel: View {
    let script: URL
    @State private var title = "Orders"
    @State private var count = 0

    var body: some View {
        VStack {
            TextField("Title", text: $title)
            ForeignView(ForeignProgram<Input, Edit>(script: script),
                        input: Input(title: title)) { edit in
                count = edit.count
            }
            Text("Count: \\(count)")
        }
    }
}`, fixture),

  ForeignViewError: sample("Retry with a new panel identity", counter + `

struct RetryingPanel: View {
    let script: URL
    @State private var attempt = 0

    var body: some View {
        ForeignView(ForeignProgram<Input, Edit>(script: script),
                    input: Input(title: "Orders")) { edit in
            print(edit.count)
        } failure: { error in
            VStack {
                Text(verbatim: error.message)
                Button("Retry") { attempt += 1 }
            }
        }
        .id(attempt)
    }
}`, "Try a missing file, then restore it at the same URL and press Retry. The new identity starts a fresh worker."),

  EmbeddedDebug: sample("Request a capture from the host window", `import AppKit
import ForeignViewsEmbedded

@MainActor func capture(_ window: NSWindow) {
    #if DEBUG
    EmbeddedDebug.snapshotIfRequested(window)
    #endif
}`, "Set `FOREIGN_VIEWS_SNAPSHOT` to a writable path ending in `.png` before starting a debug build. Call this once after the panel has mounted."),

  OffscreenHost: sample("Run a short, hidden SwiftUI check", `import AppKit
import ForeignViewsEmbedded
import SwiftUI

@main @MainActor enum Check {
    static func main() {
        guard OffscreenHost.isRequested else { return }
        OffscreenHost.run(size: CGSize(width: 320, height: 160)) {
            Text("Ready").task { @MainActor in
                print("Mounted")
                NSApplication.shared.terminate(nil)
            }
        }
    }
}`, "Use this entry point in a dedicated executable with `FOREIGN_VIEWS_OFFSCREEN=1`. It prints `Mounted` and exits when the view appears."),

  NativeComponent: sample("Mount a label and register its factory", label + `

@MainActor func install(in registry: any NativeRegistrar) throws {
    try registry.register("example.status@1", StatusLabel.self,
                          contract: nil, acceptsChildren: false)
}`, "Send options such as `{\"text\":\"Ready\"}`. This example relies on the default preparation step, so it accepts no binary payload."),

  NativeCommandComponent: sample("Select the text in a custom field", `import AppKit
import ForeignViewsModules

@MainActor final class NameField: NativeComponent, NativeCommandComponent {
    struct Options: Decodable { let placeholder: String }
    enum Command: Decodable, Sendable {
        case selectAll

        init(from decoder: any Decoder) throws {
            let call = try NativeCall(decoder)
            guard call.name == "selectAll" else { throw NativeModuleError.invalidCommand }
            try call.noValue()
            self = .selectAll
        }
    }

    private let field = NSTextField()
    var view: NSView { field }

    init(context: NativeContext) {}
    func update(_ options: Options) { field.placeholderString = options.placeholder }
    func perform(_ command: Command) {
        switch command {
        case .selectAll: field.selectText(nil)
        }
    }
}`, "This manually registered control accepts one operation with no payload. For a generated module, declare selectAll as void in commands and use the generated enum and conformance."),

  NativeRegistrar: sample("Install a control for one Swift-owned panel", "import ForeignViewsEmbedded\n" + label + `

func makePanel(script: URL) -> ForeignProgram<String, String> {
    ForeignProgram(script: script) { registry in
        try registry.register("example.status@1", StatusLabel.self,
                              contract: nil, acceptsChildren: false)
    }
}`, "This example registers a handwritten type. For generated modules, call the generated installer so both sides share the same contract fingerprint."),

  NativeObject: sample("Release AppKit target and action references", `import AppKit
import ForeignViewsModules

@MainActor final class CloseButton: NSObject, NativeComponent {
    struct Options: Decodable { let title: String }
    private let button = NSButton()
    private let context: NativeContext
    var view: NSView { button }

    init(context: NativeContext) {
        self.context = context
        super.init()
        button.target = self
        button.action = #selector(closePanel)
    }

    @objc private func closePanel() { context.emit("onClose") }
    func update(_ state: Options) { button.title = state.title }
    func dismantle() {
        button.target = nil
        button.action = nil
    }
}`, "Clicking the button queues one `onClose` event. Removal disconnects the action."),

  NativeControllerComponent: sample("Let the host own controller containment", `import AppKit
import ForeignViewsModules

@MainActor final class SearchPanel: NativeControllerComponent {
    struct Options: Decodable { let hint: String }
    private let field = NSSearchField()
    let controller = NSViewController()

    init(context: NativeContext) { controller.view = field }
    func update(_ state: Options) {
        field.placeholderString = state.hint
    }
}

@MainActor func install(in registry: any NativeRegistrar) throws {
    try registry.registerController("example.search@1", SearchPanel.self,
                                    contract: nil)
}`, "Changing the hint keeps the existing search field and its first responder state."),

  NativeSwiftComponent: sample("Wrap children in a SwiftUI group box", `import ForeignViewsModules
import SwiftUI

enum Frame: NativeSwiftComponent {
    struct Options: Decodable, Sendable { let title: String }
    static let acceptsChildren = true

    static func body(_ options: Options, context: NativeContext,
                     children: NativeChildren) -> some View {
        GroupBox(options.title) { children }
    }
}

@MainActor func install(in registry: any NativeRegistrar) throws {
    try registry.registerSwiftUI("example.frame@1", Frame.self, contract: nil)
}`, "Children inherit the surrounding SwiftUI environment, including the foreground style and accessibility settings."),

  NativeChildren: sample("Render two named slots in declaration order", `import ForeignViewsModules
import SwiftUI

enum Card: NativeSwiftComponent {
    struct Options: Decodable, Sendable {}
    static let acceptsChildren = true
    static let slotNames = ["heading", "detail"]

    static func body(_ options: Options, context: NativeContext,
                     children: NativeChildren) -> some View {
        VStack(alignment: .leading) {
            children.content(at: 0).font(.headline)
            children.content(at: 1)
        }
    }
}`, "Declare `heading` and `detail` in the same order in the module. The host rejects missing or reordered slot groups."),

  NativeContext: sample("Round-trip an AppKit edit", `import AppKit
import ForeignViewsModules

@MainActor func render(_ slider: NSSlider, context: NativeContext) {
    slider.doubleValue = context.boundValue("gain", fallback: 0.0)
}

@MainActor func changed(_ slider: NSSlider, context: NativeContext) {
    context.setBoundValue("gain", slider.doubleValue)
}`, "Declare a `Double` binding named `gain`. Call `render` during update and `changed` in the slider action. Each accepted change advances that field’s revision."),

  NativeBindingUpdate: sample("Pair a switch with its acknowledgement", `import ForeignViewsModules
import SwiftUI

enum AlertSwitch: NativeSwiftComponent {
    struct Options: Decodable, Sendable {
        let enabled: Bool
        let revision: Int?
    }
    static let acceptsChildren = false

    static func bindings(_ options: Options) -> [NativeBindingUpdate] {
        [.init("enabled", options.enabled,
               event: "onEnabled", revision: options.revision)]
    }

    static func body(_ options: Options, context: NativeContext,
                     children: NativeChildren) -> some View {
        Toggle("Alerts", isOn: context.binding("enabled", fallback: false))
    }
}`, "The worker returns the last revision it has processed. An older reply cannot overwrite a newer local toggle."),

  NativeCall: sample("Decode the expected command and reject unknown names", `import ForeignViewsModules

enum Command: Decodable, Sendable {
    case focus
    case select(Int)

    init(from decoder: any Decoder) throws {
        let call = try NativeCall(decoder)
        switch call.name {
        case "focus":
            try call.noValue()
            self = .focus
        case "select":
            self = .select(try call.value(Int.self))
        default:
            throw NativeModuleError.invalidCommand
        }
    }
}`, "Use `{\"name\":\"focus\"}` or `{\"name\":\"select\",\"value\":2}`. A `focus` request containing `value` fails, even when the value is null."),

  NoNativeCommand: sample("Make a control’s command policy explicit", label.replace("    struct Options", "    typealias Command = NoNativeCommand\n    struct Options"), "Omitting the type alias has the same effect. Use a decodable command enum to enable imperative requests."),

  NativeModuleError: sample("Catch an invalid wire value at the boundary", `import ForeignViewsModules

func acceptsDate(_ milliseconds: Int) throws -> Bool {
    do {
        try NativeValues.validate(UnixMilliseconds.self, milliseconds)
        return true
    } catch NativeModuleError.invalidValue {
        return false
    }
}`, "The function rejects dates outside the supported range and propagates any unrelated error."),

  NativeBudget: sample("Validate a group of arrays against one limit", `import ForeignViewsModules

func validateRows(_ rows: [[Int]]) throws {
    var budget = NativeBudget()
    try rows.validateNative(&budget)
}`, "Each array and each integer spends one unit. Sixteen rows of 4,096 numbers exhaust the shared budget even though each row fits its own limit."),

  NativeFieldValue: sample("Validate a record and its nested fields", `import ForeignViewsModules

struct Sample: Codable, Sendable, NativeFieldValue {
    let label: String?
    let readings: [Double]

    func validateNative(_ budget: inout NativeBudget) throws {
        try budget.take()
        try label.validateNative(&budget)
        try readings.validateNative(&budget)
    }
}`, "The record, a present label field, the array and each reading share the caller’s budget. An absent label consumes no unit."),

  NativeService: sample("Prepare a cancellable service method", `import ForeignViewsModules

enum Titles: NativeService {
    static func prepare(_ call: NativeCall) throws -> NativeServiceOperation {
        guard call.name == "uppercase" else {
            throw NativeModuleError.invalidCommand
        }
        let text = try call.value(String.self)
        return NativeServiceOperation {
            try Task.checkCancellation()
            return text.uppercased()
        }
    }
}`, "Decode the argument before returning the operation. The asynchronous closure captures the string, so it can run outside the UI actor."),

  NativeServiceOperation: sample("Choose a value or a void reply", `import ForeignViewsModules

func lookup(_ name: String) -> NativeServiceOperation {
    NativeServiceOperation { name.uppercased() }
}

func pause() -> NativeServiceOperation {
    NativeServiceOperation { () -> Void in
        try await Task.sleep(for: .milliseconds(50))
    }
}`, "The first operation replies with a JSON string. The second supports cancellation while waiting and replies with JSON `null` on success."),

  NativeServiceFailure: sample("Return a recoverable error to script", `import ForeignViewsModules

func rename(_ title: String) -> NativeServiceOperation {
    NativeServiceOperation {
        guard !title.isEmpty else {
            throw NativeServiceFailure("emptyTitle", "Enter a title.")
        }
        return title
    }
}`, "Handle `emptyTitle` in the calling UI. Keep paths, access tokens and raw system errors out of both fields."),

  NativeValueAdapter: sample("Expose an integer percentage as a fraction", `import ForeignViewsModules

enum Percent: NativeValueAdapter {
    static func accepts(_ value: Int) -> Bool { (0...100).contains(value) }
    static func decode(_ value: Int) -> Double { Double(value) / 100 }
    static func encode(_ value: Double) -> Int? {
        guard (0...1).contains(value) else { return nil }
        return Int((value * 100).rounded())
    }
}`, "A picker edit of `0.669` encodes as `67`. Reading back the accepted value displays `0.67`."),

  NativeValues: sample("Adapt an integer binding for a date picker", `import ForeignViewsModules
import SwiftUI

struct DueDate: View {
    @Binding var milliseconds: Int

    var body: some View {
        DatePicker("Due", selection: NativeValues.binding(
            UnixMilliseconds.self, $milliseconds))
    }
}`, "Validate the initial milliseconds before creating the view. Accepted edits reach the original binding in the same SwiftUI transaction."),

  UnixMilliseconds: sample("Decode a validated instant", `import ForeignViewsModules
import Foundation

@MainActor func instant(_ milliseconds: Int) throws -> Date {
    try NativeValues.validate(UnixMilliseconds.self, milliseconds)
    return NativeValues.value(UnixMilliseconds.self, milliseconds)
}`, "Passing zero returns the start of 1970 UTC. The displayed date can differ by time zone."),

  AppKitColorRGBA8: sample("Round-trip an AppKit color including alpha", `import AppKit
import ForeignViewsModules

@MainActor func checkColor() {
    let color = AppKitColorRGBA8.decode(0x3366CC80)
    precondition(AppKitColorRGBA8.encode(color) == 0x3366CC80)
}`, "The last byte is alpha. Here `0x80` gives 128/255 opacity."),

  SwiftUIColorRGBA8: sample("Keep a color picker’s alpha byte", `import ForeignViewsModules
import SwiftUI

struct Ink: View {
    @State private var rgba = 0x3366CC80

    var body: some View {
        ColorPicker("Ink", selection: NativeValues.binding(
            SwiftUIColorRGBA8.self, $rgba), supportsOpacity: true)
    }
}`, "Changing opacity updates the lowest byte of `rgba`. A solid sRGB value is stored for the current appearance."),
};
