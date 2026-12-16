import AppKit
import QuartzCore

struct MailLine: Decodable {
    let id: Int
    let title: String
    let unread: Bool
}

struct Frame: Encodable {
    let gapMs, budgetMs, submitMs, remainingMs: Double
}

struct MailTrial: Encodable {
    var idleMs = 0.0
    var idleCPUMs = 0.0
    var startMiB = 0.0
    var scrolledMiB = 0.0
    var endMiB = 0.0
    var width = 0.0
    var height = 0.0
    var maxRefreshHz = 0
    var calibration: [Double] = []
    var steps: [Frame] = []
    var jumps: [Frame] = []
    var highlightMs: [Double] = []
    var responseMs: [Double] = []
    var keyTargetMs: [Double] = []
    var visibleChecks = 0
    var partialChecks = 0
    var reusedCells = 0
    var axSelections = 0
}

struct InvalidTrial: Error, CustomStringConvertible {
    let description: String
    init(_ description: String) { self.description = description }
}
func check(_ condition: Bool, _ description: @autoclosure () -> String) throws {
    if !condition { throw InvalidTrial(description()) }
}
func footprint() throws -> Double {
    var vm = task_vm_info_data_t()
    var count = mach_msg_type_number_t(MemoryLayout.size(ofValue: vm) / MemoryLayout<integer_t>.size)
    let result = withUnsafeMutablePointer(to: &vm) {
        $0.withMemoryRebound(to: integer_t.self, capacity: Int(count)) {
            task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count)
        }
    }
    try check(result == KERN_SUCCESS, "task_info failed")
    return Double(vm.phys_footprint) / 1_048_576
}
func cpu() throws -> Double {
    var usage = rusage()
    try check(getrusage(RUSAGE_SELF, &usage) == 0, "getrusage failed")
    return Double(usage.ru_utime.tv_sec + usage.ru_stime.tv_sec) * 1000 +
        Double(usage.ru_utime.tv_usec + usage.ru_stime.tv_usec) / 1000
}

@MainActor final class CellSample {
    weak var cell: NSView?
    let id: Int
    init(_ cell: NSView, _ id: Int) { self.cell = cell; self.id = id }
}
