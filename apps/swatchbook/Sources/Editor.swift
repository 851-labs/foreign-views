import ForeignViewsEmbedded
import SwiftUI

enum Renderer: String, CaseIterable, Identifiable {
    case appKit = "AppKit", react = "React", solid = "Solid"
    var id: String { rawValue }
    var title: String { self == .appKit ? "TypeScript" : rawValue }
    var program: ForeignProgram<PanelInput, Edit> {
        let directory = Bundle.main.resourceURL ?? Bundle.main.bundleURL
        return ForeignProgram(script: directory.appendingPathComponent(rawValue + ".js"))
    }
}

struct Editor: View {
    let renderer: Renderer
    let title: String
    @Binding var shade: Shade
    @State private var attempt = 0

    var body: some View {
        ForeignView(renderer.program, input: PanelInput(title, shade)) { edit in
            shade.apply(edit)
        } failure: { error in
            VStack {
                Text("Unable to load \(title.lowercased()) controls").font(.headline)
                Text(error.message).font(.caption).lineLimit(3).textSelection(.enabled)
                Button("Retry") { attempt += 1 }
            }
        }
        .id(attempt)
        .accessibilityElement(children: .contain)
        .accessibilityLabel(title + " color")
        .padding(.horizontal, 20)
        .frame(maxWidth: .infinity, minHeight: 184, maxHeight: 184)
        .background(Color(nsColor: .controlBackgroundColor), in: .rect(cornerRadius: 21))
        .overlay { RoundedRectangle(cornerRadius: 21).strokeBorder(.primary.opacity(0.07)) }
    }
}
