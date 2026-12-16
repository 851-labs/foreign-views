import { NSButton, NSTextField } from "@foreign-views/appkit";
import { embed } from "@foreign-views/appkit/embedded";
import { HStack, Slider, Spacer, Symbol, Text, VStack } from "@foreign-views/swiftui";
import { change, channels, hex, label, maximum, requirements, rotate, value, type Input, type Message } from "./model";

embed<Input, Message>((initial, send) => {
  const dot = new Symbol({ icon: "circle.fill", color: initial.rgb, symbolSize: 21, accessibilityHidden: true });
  const name = new Text(initial.title, { size: 16, weight: "semibold" });
  const code = new NSTextField({ text: hex(initial), size: 13, secondary: true, mono: true, selectable: true, layout: { width: 66 } });
  const turn = new NSButton({ ...rotate(initial), onPress: () => send({ channel: "rotate" }) });
  const header = new HStack([dot, name, code, new Spacer(), turn], { spacing: 9, bottom: 6 });

  const rows = channels.map(channel => {
    const title = new HStack([new Text(label(channel), { accessibilityHidden: true }), new Spacer()], { spacing: 0, width: 74 });
    const slider = new Slider({
      label: initial.title + " " + channel, max: maximum(channel), value: initial[channel],
      tint: initial.rgb, onChange: n => send(change(channel, n)),
    });
    const text = new Text(value(initial, channel), { digits: true, accessibilityHidden: true });
    const readout = new HStack([new Spacer(), text], { spacing: 0, width: 38 });
    return { view: new HStack([title, slider, readout], { spacing: 10 }), update(next: Input) {
      slider.set({ value: next[channel], label: next.title + " " + channel, tint: next.rgb });
      text.setText(value(next, channel));
    } };
  });

  const view = new VStack([header, ...rows.map(row => row.view)], {
    spacing: 12, fill: true, accessibilityGroup: true, accessible: initial.title + " color",
  });
  return {
    view,
    update(next) {
      view.set({ accessible: next.title + " color" });
      dot.set({ color: next.rgb });
      name.setText(next.title);
      code.stringValue = hex(next);
      turn.set(rotate(next));
      for (const row of rows) row.update(next);
    },
  };
}, requirements);
