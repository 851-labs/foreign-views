import { NSTextField, label } from "@foreign-views/appkit";
import { embed } from "@foreign-views/appkit/embedded";
import { defineNativeService } from "@foreign-views/core";

const service = defineNativeService({
  name: "test.service@1", contract: "a".repeat(32),
  methods: { echo: { input: "string", output: "string" } },
});

embed<string, string>((initial, send) => {
  const view = new NSTextField({ text: "Waiting" });
  const cancel = new AbortController();
  const old = service.echo("obsolete", { signal: cancel.signal });
  cancel.abort();
  old.then(() => send("unexpected"), e => send(e.name));
  function update(input: string) {
    service.echo(input).then(text => {
      view.stringValue = text;
      send(text);
    }, e => send(e.message));
  }
  update(initial);
  return { view, update };
}, { requires: [label, service] });
