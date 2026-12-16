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
    let result = try await web.evaluateJavaScript(#"""
      (() => {
        const $ = id => document.getElementById(id)
        const eq = (actual, expected, key) => {
          if (actual !== expected) throw Error(key + " expected " + expected + ", got " + actual)
        }
        const search = term => {
          $("search").value = term
          $("search").dispatchEvent(new Event("input"))
        }
        const dump = JSON.parse($("data").textContent)
        eq($("name").textContent, "Toggle", "default")
        eq($("compact").hidden, innerWidth > 685, "compact layout")
        $("compact").value = "Stepper"
        $("compact").dispatchEvent(new Event("change"))
        eq($("name").textContent, "Stepper", "compact selector")
        eq($("list").children.length, dump.types, "all")
        $("choices").children[1].click()
        eq($("list").children.length, dump.supported, "checked")
        $("choices").children[2].click()
        eq($("list").children.length, dump.types - dump.supported, "other")
        eq($("available").hidden, true, "missing declaration")
        eq($("missing").hidden, false, "wrapper guidance")
        $("choices").children[0].click()
        search("not-a-match")
        eq($("list").children.length, 0, "no match")
        search("isOn")
        eq(Array.from($("list").children).some(b => b.dataset.name === "Toggle"),true,"by field")
        search("tOgGle")
        eq($("name").textContent, "Toggle", "case insensitive")
        for (const [index,key] of ["ts","react","solid"].entries()) {
          $("tabs").children[index].click()
          eq($("output").textContent,dump.samples[$("forms").value][key],"example " + key)
        }
        $("tabs").children[3].click()
        search("")
        let checked = 0
        for (const [n,view] of dump.views.entries()) {
          if (!view.forms.length) continue
          $("list").children[n].click()
          for (const form of view.forms) {
            $("forms").value = form.id
            $("forms").dispatchEvent(new Event("change"))
            const emitted = JSON.parse($("output").textContent)
            eq(JSON.stringify(emitted.views),JSON.stringify([form.declaration]),view.name)
            eq($("command").textContent.includes(form.id),true,"command")
            eq($("swift").textContent,dump.samples[form.id].call,"Swift expression")
            ++checked
          }
          eq(document.documentElement.scrollWidth <= innerWidth,true,"viewport width for " + view.name)
        }
        eq(checked,dump.calls,"total")
        $("tabs").children[0].click()
        search("")
        window.scrollTo(0,0)
        return checked
      })()
      """#)
    print("WebKit verified \(result ?? 0) declarations at \(Int(width)) pt")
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
