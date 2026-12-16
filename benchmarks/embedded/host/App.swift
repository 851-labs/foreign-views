import ForeignViewsEmbedded
import PanelMeasurement
import SwiftUI

@main struct SwiftHost: App {
    private var program: ForeignProgram<Int,String> {
        let directory = Bundle.main.resourceURL ?? Bundle.main.bundleURL
        return ForeignProgram(script: directory.appendingPathComponent("Counter.js")) { registry in
            try ForeignViewsBindings.install(in: registry)
        }
    }

    var body: some Scene {
        Window("Panel comparison", id: "comparison") {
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
            .onAppear {
                NSApp.setActivationPolicy(.regular)
                NSApp.activate(ignoringOtherApps: true)
            }
        }
        .windowStyle(.hiddenTitleBar)
        .windowResizability(.contentSize)
    }
}
