import Foundation
import Testing
@testable import ForeignViewsNative

// AppKit's delegate, menu and event queue belong to the whole process. Re-run
// one SwiftPM case in a private process so its event loop cannot dispatch input
// to another test.
func inIsolatedApplication(_ name: String, _ operation: @MainActor @Sendable () async throws -> Void) async throws {
    var environment = ProcessInfo.processInfo.environment
    let marker = "Completed isolated test " + name
    if environment["FV_APPLICATION_TEST"] == name {
        DispatchQueue.global().asyncAfter(deadline: .now() + 30) { exit(124) }
        let offscreen = await WindowPresentation.offscreen
        try #require(offscreen)
        try await operation()
        print(marker)
        return
    }

    let task = Process()
    task.executableURL = URL(filePath: CommandLine.arguments[0])
    let flag = try #require(CommandLine.arguments.firstIndex(of: "--test-bundle-path"))
    let bundle = CommandLine.arguments[flag + 1]
    task.arguments = ["--test-bundle-path", bundle, "--filter", name, bundle, "--testing-library", "swift-testing"]
    environment["FV_APPLICATION_TEST"] = name
    environment["FOREIGN_VIEWS_OFFSCREEN"] = "1"
    environment["FOREIGN_VIEWS_VISIBLE_TESTS"] = "0"
    environment.removeValue(forKey: "FOREIGN_VIEWS_SNAPSHOT")
    // AppKit can terminate a process before LLVM finishes its exit-time
    // write. Darwin continuous mode (%c) records counters as they change,
    // with one file per process (%p) for SwiftPM to merge after exit.
    let inherited = environment["LLVM_PROFILE_FILE"].map { URL(filePath: $0).deletingLastPathComponent().path }
    if let directory = environment["FV_NATIVE_COVERAGE_DIR"] ?? inherited {
        environment["LLVM_PROFILE_FILE"] = directory + "/" + name + "-%c%p.profraw"
    }
    task.environment = environment
    let output = Pipe()
    task.standardOutput = output
    // Keep the child's Swift Testing summary separate from the parent run.
    task.standardError = output
    try task.run()
    let transcript = String(decoding: output.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self)
    task.waitUntilExit()
    #expect(task.terminationReason == .exit && task.terminationStatus == 0, "Isolated test failed: \(name)\n\(transcript)")
    #expect(!transcript.contains("LLVM Profile Error") && !transcript.contains("LLVM Profile Warning"), "\(name): \(transcript)")
    if let directory = environment["FV_NATIVE_COVERAGE_DIR"] {
        let profile = URL(filePath: directory).appendingPathComponent("\(name)-\(task.processIdentifier).profraw")
        let metadata = try profile.resourceValues(forKeys: [.fileSizeKey])
        #expect((metadata.fileSize ?? 0) > 0, "Empty child profile for \(name)")
    }
    // SwiftPM also returns success when the filter didn't find a test.
    #expect(transcript.contains(marker), "Did not finish \(name)\n\(transcript)")
}
