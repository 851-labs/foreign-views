import { expect, test } from "bun:test";
import { batch, button, NSButton, NSTextField } from "@foreign-views/appkit";
import { embed } from "@foreign-views/appkit/embedded";
import { EventID } from "@foreign-views/core";
import { changes } from "../../core/src/inspect/changes";
import { withPanelHost } from "../../core/tests/script-host";

test("the panel retains its control, reports current input and releases it on disposal", async () => {
  await withPanelHost(host => {
    host.capabilities.push({ name: button.name, kind: "appkit", children: false });
    let builds = 0, disposed = 0;
    let control!: NSButton;
    embed<string, { title: string }>((title, send) => {
      builds++;
      control = new NSButton({ title, onPress: () => send({ title: control.props.title }) });
      return {
        view: control,
        update(title) { control.set({ title }); },
        dispose() { disposed++; },
      };
    }, { requires: [button] });

    expect(builds).toBe(0);
    host.update("Save");
    const id = control.handle!;
    batch(() => host.update("Publish"));
    expect(builds).toBe(1);
    expect(changes(host.packets[1])).toEqual([{ id, op: "patch", keys: ["nativeConfig"] }]);
    host.event(id, EventID.native, 0, 0, '{"name":"onPress"}');
    expect(host.messages).toEqual([{ title: "Publish" }]);
    host.dispose();
    host.dispose();
    host.update("Late");
    expect(disposed).toBe(1);
    expect(control.handle).toBeUndefined();
    expect(control.props.title).toBe("Publish");
    expect(host.errors).toEqual([]);
  });
});

test("a rejected initial view is disposed and the next input can build a clean panel", async () => {
  await withPanelHost(host => {
    const disposed: string[] = [];
    embed<string, never>(title => {
      const view = new NSTextField({ text: title, layout: { width: title ? 96 : -1 } });
      return { view, update(next) { view.stringValue = next; }, dispose() { disposed.push(title); } };
    });
    expect(() => host.update("")).toThrow("layout");
    expect(host.packets).toHaveLength(0);
    expect(disposed).toEqual([""]);
    host.update("Valid");
    expect(host.packets).toHaveLength(1);
    host.dispose();
    expect(disposed).toEqual(["", "Valid"]);
  });
});
