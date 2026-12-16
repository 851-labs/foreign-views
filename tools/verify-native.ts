import { strict as assert } from "node:assert";
import { checkWindow } from "./window-check";
import { launch, NSWindow, NSButton, row, type View } from "@foreign-views/appkit";
import { MetalView } from "@foreign-views/metal";
import { Text, VStack } from "@foreign-views/swiftui";

// Acknowledgement comes from the drawable's actual MTKView delegate. There is
// no animation timer on the worker, and no synthetic FPS value in this test.
const host = process.argv[2];
if (host === "appkit" || host === "swiftui") {
  launch(() => {
    const status = new Text("Waiting");
    let live = false;
    const surface = new MetalView({
      shader: "fragment float4 fvFragment(FVVertex v [[stage_in]]) { return float4(v.uv, 0.1, 1.); }",
      fill: true, grow: true, fps: 30, width: 160, height: 110,
      onError(message) { if (message) throw Error(message); },
      onStats(fps, elapsed) {
        if (live || fps <= 0 || elapsed <= 0) return;
        live = true;
        status.setText("Drawing");
        surface.pause();
      },
    });
    const control = new NSButton({ title: "Native" });
    const root: View = host === "appkit"
      ? row([new VStack([status, control]), surface], { padding: 24, spacing: 14 })
      : new VStack([status, row([control]), surface], { spacing: 8 });
    const window = new NSWindow({ host, width: 360, height: 240, title: "Composition test" });
    window.contentView = root;
    return window;
  });
} else {
  for (const kind of ["appkit", "swiftui"]) {
    await checkWindow([process.execPath, import.meta.path, kind], {}, async ({ commits, until }) => {
      await until(() => commits.length >= 2, "first completed Metal frames in " + kind);
      assert.equal(commits[1].nodes, commits[0].nodes);
      assert.equal(commits[1].commands, 2, "label and pause");
      assert(commits[1].bytes < 100);
      await Bun.sleep(150);
      assert.equal(commits.length, 2);
      console.log(kind, "· native Metal clock · pause and label", commits[1].bytes, "bytes");
    });
  }
  await checkWindow([process.execPath, "tools/dev.ts", "logbook"], {}, async ({ commits }) => {
    assert(commits[0].nodes < 60 && commits[0].bytes > 6_000_000);
    console.log("Logbook · 100,000 records ·", commits[0].nodes, "views");
  });
}
