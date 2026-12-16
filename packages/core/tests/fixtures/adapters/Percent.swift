import ForeignViewsModules

enum Percent: NativeValueAdapter {
    static func accepts(_ value: Int) -> Bool { (0...100).contains(value) }
    static func decode(_ value: Int) -> Double { Double(value) / 100 }
    static func encode(_ value: Double) -> Int? {
        guard (0...1).contains(value) else { return nil }
        return Int((value * 100).rounded())
    }
}
