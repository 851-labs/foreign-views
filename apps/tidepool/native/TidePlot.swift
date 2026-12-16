import Accessibility
import Charts
import SwiftUI

/// The module owns hit testing and cursor feedback. Only a change to the
/// selected quarter hour crosses back to TypeScript.
struct TidePlot: View {
    let options: TidePlotOptions
    let events: TidePlotEvents
    let slots: TidePlotSlots

    @State private var selection: Int?
    private var minute: Int { selection ?? options.startMinute }
    private var selected: TidePlotSample? { options.samples.first { $0.minute == minute } }

    var body: some View {
        GeometryReader { geo in
            VStack(spacing: 0) {
                slots.controls
                    .frame(height: 60)
                    .padding(.leading, 91)
                    .padding(.trailing, 22)
                slots.reading
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.leading, 36)
                Spacer(minLength: 0)
            }
            VStack(spacing: 0) {
                plot
                    .padding(.horizontal, 30)
                    .padding(.bottom, 14)
                slots.turns
                    .frame(height: 94)
                    .padding(.horizontal, 26)
            }
            .frame(height: geo.size.height * 0.54)
            .frame(maxHeight: .infinity, alignment: .bottom)
        }
        .background { Headlands() }
        .onChange(of: options.revision) { selection = nil }
    }

    private var plot: some View {
        Chart {
            ForEach(options.samples, id: \.minute) { sample in
                AreaMark(x: .value("Time", sample.minute), y: .value("Water level", sample.height))
                    .interpolationMethod(.monotone)
                    .foregroundStyle(LinearGradient(colors: [Color(hex: 0x60eddb).opacity(0.81),
                        Color(hex: 0x0994bb).opacity(0.67), Color(hex: 0x005380).opacity(0.17)],
                        startPoint: .top, endPoint: .bottom))
                LineMark(x: .value("Time", sample.minute), y: .value("Water level", sample.height))
                    .interpolationMethod(.monotone)
                    .lineStyle(StrokeStyle(lineWidth: 2.5, lineCap: .round))
                    .foregroundStyle(Color(hex: 0x96fff4))
            }
            if let s = selected {
                RuleMark(x: .value("Selected time", s.minute))
                    .foregroundStyle(.white.opacity(0.62))
                    .lineStyle(StrokeStyle(lineWidth: 1.25, dash: [4, 3]))
                PointMark(x: .value("Selected time", s.minute), y: .value("Level", s.height))
                    .symbol {
                        Circle().fill(Color(hex:0xffad64)).frame(width: 12, height: 12)
                            .overlay(Circle().stroke(.white, lineWidth: 2.5))
                            .shadow(color: .black.opacity(0.3), radius: 3)
                    }
            }
        }
        .chartXScale(domain: 0...1440, range: .plotDimension(padding: 1))
        .chartYScale(domain: 0.0...3.25, range: .plotDimension(padding: 0))
        .chartXAxis {
            AxisMarks(values: Array(stride(from: 0, through: 1440, by: 180))) { mark in
                AxisGridLine(stroke: .init(lineWidth: 0.7, dash: [2, 4])).foregroundStyle(.white.opacity(0.15))
                if let time = mark.as(Int.self) {
                    AxisValueLabel(anchor: time == 0 ? .topLeading : time == 1440 ? .topTrailing : .top) {
                        Text(Self.time(time)).font(.system(size: 11, weight: .medium)).monospacedDigit()
                            .foregroundStyle(Color(hex: 0xc3dbe4)).padding(.top, 6).fixedSize()
                    }
                }
            }
        }
        .chartYAxis {
            AxisMarks(position: .leading, values: [0.0, 1.0, 2.0, 3.0]) { mark in
                AxisGridLine().foregroundStyle(.white.opacity(0.15))
                if let height = mark.as(Double.self) {
                    AxisValueLabel {
                        Text(options.feet ? String(format: "%.1f ft", height/0.3048) : "\(Int(height)) m")
                            .font(.system(size: 11, weight: .medium)).monospacedDigit()
                            .foregroundStyle(Color(hex: 0xc3dbe4)).padding(.trailing, 6)
                    }
                }
            }
        }
        .chartOverlay { proxy in
            GeometryReader { proxyGeo in
                Rectangle().fill(.clear).contentShape(Rectangle())
                    .gesture(DragGesture(minimumDistance: 0).onChanged { event in
                        guard let anchor = proxy.plotFrame else { return }
                        let area = proxyGeo[anchor]
                        guard area.width > 0 else { return }
                        let x = min(max(0, event.location.x - area.minX), area.width)
                        if let raw = proxy.value(atX: x, as: Double.self) { pick(Int(raw.rounded())) }
                    })
            }
        }
        .focusable()
        .onKeyPress(.leftArrow) { pick(minute-15); return .handled }
        .onKeyPress(.rightArrow) { pick(minute+15); return .handled }
        .accessibilityElement(children: .ignore)
        .accessibilityChartDescriptor(TideChartDescription(samples: options.samples, feet: options.feet))
        .accessibilityLabel("Simulated tides")
        .accessibilityValue(readout)
        .accessibilityAdjustableAction { direction in pick(minute + (direction == .increment ? 15 : -15)) }
        .help("Drag to explore. Use the left and right arrow keys to move by 15 minutes.")
    }

    private var readout: String {
        guard let selected else { return Self.time(minute) }
        return Self.time(minute) + ", " + TideChartDescription.label(selected.height, inFeet: options.feet)
    }

    fileprivate nonisolated static func time(_ minute: Int) -> String {
        String(format: "%02d:%02d", minute/60, minute%60)
    }

    private func pick(_ proposed: Int) {
        let samples = options.samples
        guard let i = samples.indices.min(by: {
            abs(samples[$0].minute - proposed) < abs(samples[$1].minute - proposed)
        }), samples[i].minute != minute else { return }
        let sample = samples[i]
        selection = sample.minute
        let rising = samples[min(i+1,samples.count-1)].height > samples[max(0,i-1)].height
        events.onSelect(TidePlotCursor(rising: rising, sample: sample), revision: options.revision)
    }
}

/// One accessible series with meaningful clock times and units. The filled
/// area and the line trace the same samples.
private struct TideChartDescription: AXChartDescriptorRepresentable {
    let samples: [TidePlotSample]
    let feet: Bool

    static func label(_ height: Double, inFeet: Bool) -> String {
        inFeet ? String(format: "%.2f feet", height/0.3048) : String(format: "%.2f meters", height)
    }

    func makeChartDescriptor() -> AXChartDescriptor {
        let time = AXNumericDataAxisDescriptor(title: "Time", range: 0...1440,
            gridlinePositions: Array(stride(from: 0.0, through: 1440, by: 180))) {
                TidePlot.time(Int($0.rounded()))
            }
        let height = AXNumericDataAxisDescriptor(title: "Water level", range: 0...3.25,
            gridlinePositions: [0, 1, 2, 3]) { [feet] in Self.label($0, inFeet: feet) }
        let tides = AXDataSeriesDescriptor(name: "Water level", isContinuous: true,
            dataPoints: samples.map { AXDataPoint(x: Double($0.minute), y: $0.height) })
        return AXChartDescriptor(title: "Simulated tides", summary: "A day of quarter-hour readings",
                                 xAxis: time, yAxis: height, series: [tides])
    }

    func updateChartDescriptor(_ descriptor: AXChartDescriptor) {
        let next = makeChartDescriptor()
        descriptor.yAxis = next.yAxis
        descriptor.series = next.series
    }
}
