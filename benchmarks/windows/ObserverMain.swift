import ForeignViewsEmbedded
import Foundation

// Only the JavaScriptCore benchmark executable links this entry point.
// Register the same window observer at startup as the two Swift references.
let url = Bundle.main.privateFrameworksURL!.appending(path: "libWindowProbe.dylib")
guard let library = dlopen(url.path, RTLD_NOW), let install = dlsym(library, "fv_observe_window")
    else { fatalError("Missing window probe") }
unsafeBitCast(install, to: (@convention(c) () -> Void).self)()
Standalone.run()
