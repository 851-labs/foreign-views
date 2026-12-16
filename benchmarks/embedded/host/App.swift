import ForeignViewsEmbedded
import PanelMeasurement
import SwiftUI

@main @MainActor enum Entry {
    static func main() {
        if OffscreenHost.isRequested {
            OffscreenHost.run(size: CGSize(width: 320, height: 180)) { Counter() }
        } else {
            SwiftHost.main()
        }
    }
}

struct SwiftHost: App {
    var body: some Scene {
        Window("Panel comparison", id: "comparison") {
            Counter()
                .onAppear {
                    NSApp.setActivationPolicy(.regular)
                    NSApp.activate(ignoringOtherApps: true)
                }
        }
        .windowStyle(.hiddenTitleBar)
        .windowResizability(.contentSize)
    }
}

private struct Counter: View {
    private var program: ForeignProgram<Int,String> {
        let directory = Bundle.main.resourceURL ?? Bundle.main.bundleURL
        return ForeignProgram(script: directory.appendingPathComponent("Counter.js")) { registry in
            try ForeignViewsBindings.install(in: registry)
        }
    }

    var body: some View {
        ForeignView(program, input: 0) { result in
            FileHandle.standardOutput.write(Data((result + "\n").utf8))
            NSApp.terminate(nil)
        } failure: { error in
            Text(error.message).onAppear {
                FileHandle.standardError.write(Data(error.message.utf8))
                exit(1)
            }
        }
        .frame(width: 320, height: 180)
        .ignoresSafeArea()
        .preferredColorScheme(.light)
    }
}
