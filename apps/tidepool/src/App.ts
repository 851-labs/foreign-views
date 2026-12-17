import { createHotState, NSSegmentedControl, type WindowOptions } from "@foreign-views/appkit";
import { Action, Button, HStack, Menu, Spacer, Symbol, Text, VStack } from "@foreign-views/swiftui";
import { TidePlotView, requiredViews, type TidePlotSample } from "./foreign-views.generated";
import { harbors, height, risingAt, samples, time, turns } from "./model";

export const windowOptions: WindowOptions = {
  title: "Tidepool", width: 928, height: 628, minWidth: 736, minHeight: 552,
  appearance: "light", background: 0x8abdd1, trafficLights: "inset", host: "swiftui",
  requires: requiredViews,
};

const ink = 0x102f3f;
const seafoam = 0x91f2e5;
const sand = 0xffbe87;

export default function App() {
  const state = createHotState("tidepool", { harbor: 0, feet: false, minute: 810 }).value;
  let day = samples(state.harbor);
  let changes = turns(day);
  let revision = 0;
  const reading = new Text("", { weight: "semibold", size: 54, tracking: -1.6, color: ink, digits: true });
  const direction = new Text("", { size: 15, weight: "medium", color: ink, digits: true });
  const arrow = new Symbol({ icon: "arrow.up.right", symbolSize: 14, weight: "bold", color: ink });
  const tide = new VStack([
    reading, new HStack([arrow, direction], { spacing: 6, leading: 3 }),
  ], { align: "leading", spacing: 1, top: 8 });

  function show(sample: TidePlotSample, rising: boolean) {
    state.minute = sample.minute;
    reading.setText(height(sample.height, state.feet) + (state.feet ? " ft" : " m"));
    const turning = changes.find(t => t.minute === sample.minute);
    const label = turning ? (turning.high ? "High tide" : "Low tide") : (rising ? "Rising" : "Falling");
    arrow.set({ icon: turning ? "water.waves" : rising ? "arrow.up.right" : "arrow.down.right" });
    direction.setText(label + "  ·  " + time(sample.minute));
  }

  function selectHarbor(i: number) {
    if (state.harbor === i) return;
    places[state.harbor].set({ selected: false });
    state.harbor = i;
    day = samples(i);
    changes = turns(day);
    places[i].set({ selected: true });
    station.set({ label: harbors[i].name });
    refresh();
  }
  const places = harbors.map(({name}, i) => new Button({
    label: name, selected: state.harbor === i, onPress: () => selectHarbor(i),
  }));
  const station = new Menu(places, { label: harbors[state.harbor].name, large: true });
  const units = new NSSegmentedControl({
    labels: ["m", "ft"], selected: +state.feet, layout: { accessible: "Height units", width: 82 },
    onChange(i) { state.feet = i === 1; units.set({ selected: i }); refresh(); },
  });
  const controls = new HStack([
    new Symbol({ icon: "water.waves", symbolSize: 18, weight: "semibold", color: ink }),
    new Text("Tidepool", { size: 16, weight: "semibold", color: ink }), new Spacer(),
    new Text("Simulated tides", { size: 12, color: ink, opacity: 0.78, trailing: 6 }),
    station, units,
  ], { fill: true, spacing: 10 });
  function jump(i: number) {
    const { minute } = changes[i], index = minute / 15;
    plot.set({ startMinute: minute, revision: ++revision });
    show(day[index], risingAt(day, index));
  }

  // Keep the four accessible buttons and their focus across unit and harbor changes.
  const cards = changes.map(({high}, i) => {
    const title = high ? "High tide" : "Low tide";
    const clock = new Text("", { size: 16, digits: true, weight: "semibold", color: 0xf8fffc });
    const level = new Text("", { size: 13, digits: true, color: 0xc8dce4 });
    const button = new Action([
      new Symbol({ icon: high ? "arrow.up.circle.fill" : "arrow.down.circle.fill",
        symbolSize: 23, color: high ? seafoam : sand }),
      new VStack([
        new Text(title, { size: 12, weight: "medium", color: 0xabc5d1 }),
        new HStack([clock, level], { spacing: 9 }),
      ], { align: "leading", spacing: 4 }),
    ], { fill: true, spacing: 11, height: 59, radius: 14, background: 0x164055,
      label: title, onPress: () => jump(i) });
    return { title, clock, level, button };
  });
  const events = new HStack(cards.map(card => card.button), { fill: true, spacing: 8 });

  function refresh() {
    const index = state.minute / 15;
    show(day[index], risingAt(day, index));
    const shortcuts = changes.map(({minute, height: value}, i) => {
      const { title, clock, level, button } = cards[i];
      const label = title + " at " + time(minute);
      clock.setText(time(minute));
      level.setText(height(value, state.feet) + (state.feet ? " ft" : " m"));
      button.set({ label, help: "Jump to " + time(minute) });
      return { id: "tide" + i, title: label, shortcut: "option+" + (i+1), onPress: () => jump(i) };
    });
    plot.set({
      samples: day, startMinute: state.minute, feet: state.feet, revision: ++revision,
      menuBar: [{ title: "Harbor", items: [
        ...harbors.map(({name}, i) => ({ id: "harbor" + i, title: name, checked: i === state.harbor,
          shortcut: String(i+1), onPress: () => selectHarbor(i) })),
        "separator", ...shortcuts,
      ] }],
    });
  }
  const plot = new TidePlotView({
    samples: day, revision, feet: state.feet, startMinute: state.minute,
    layout: { fill: true, grow: true },
    onSelect({ sample, rising }) { show(sample, rising); },
  }, { controls, reading: tide, turns: events });
  refresh();
  return plot;
}
