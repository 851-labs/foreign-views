// Read only the generated local file in an isolated WebKit data store.
// Exercise both layouts and every exported manifest without a browser profile.
import AppKit
import WebKit

let app = NSApplication.shared
app.setActivationPolicy(.accessory)

@MainActor func verify(width: CGFloat, height: CGFloat) async throws {
    let config = WKWebViewConfiguration()
    config.websiteDataStore = .nonPersistent()
    let web = WKWebView(frame: NSRect(x: 0, y: 0, width: width, height: height), configuration: config)
    let file = URL(fileURLWithPath: CommandLine.arguments[1])
    web.loadFileURL(file, allowingReadAccessTo: file)
    for _ in 0..<300 {
        try await Task.sleep(for: .milliseconds(30))
        if !web.isLoading, (try? await web.evaluateJavaScript("document.readyState")) as? String == "complete" { break }
    }
    let source = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("verify-catalog.js")
    let script = try String(contentsOf: source, encoding: .utf8)
    let report = try await web.evaluateJavaScript(script) as! String
    let data = Data(report.utf8)
    let result = try JSONSerialization.jsonObject(with: data) as! [String: Any]
    print("WebKit verified \(result["checked"]!) declarations at \(Int(width)) pt")
    if CommandLine.arguments.count > 3, CommandLine.arguments[2] == "--report" {
        let url = URL(fileURLWithPath: CommandLine.arguments[3])
        if width > 685 { try data.write(to: url) }
        else if try Data(contentsOf: url) != data {
            throw NSError(domain: "Catalog output differed on mobile", code: 1)
        }
        return
    }
    if CommandLine.arguments.count > 2 {
        try await Task.sleep(for: .milliseconds(200))
        let image = try await web.takeSnapshot(configuration: nil)
        let representation = NSBitmapImageRep(data: image.tiffRepresentation!)!
        let png = representation.representation(using: .png, properties: [:])!
        try png.write(to: URL(fileURLWithPath: CommandLine.arguments[2] + "-\(Int(width)).png"))
    }
}

Task { @MainActor in
    do {
        try await verify(width: 1280, height: 920)
        try await verify(width: 390, height: 845)
        exit(0)
    } catch {
        print(error as NSError)
        print((error as NSError).userInfo)
        exit(1)
    }
}
app.run()
