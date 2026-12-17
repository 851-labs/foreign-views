import { strict as assert } from "node:assert";
import { request } from "@foreign-views/core/inspect/client";
import { checkWindow } from "../window-check";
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
  await checkWindow([process.execPath, "tools/cli/dev.ts", "logbook"], {}, async ({ commits }) => {
    assert(commits[0].nodes < 60 && commits[0].bytes > 6_000_000);
    console.log("Logbook · 100,000 records ·", commits[0].nodes, "views");
  });
  await checkWindow([process.execPath, "tools/cli/dev.ts", "logbook", "--inspect"], {
    env: { FOREIGN_VIEWS_LOGBOOK_PAGED: "1", FOREIGN_VIEWS_INSPECT_ACTIONS: "1", FOREIGN_VIEWS_INSPECT_LABELS: "1" },
  }, async ({ pid, commits, until }) => {
    const loads = (start: number) => commits.slice(start).filter(c => c.bytes > 4_500).length;
    const press = async (button: string) => {
      const { nodes } = await request(pid, { cmd: "tree" });
      const target = nodes.find(node => node.label === button);
      assert(target, "No " + button + " button");
      const n = commits.length;
      await request(pid, { cmd: "press", id: target.id });
      return n;
    };
    await until(() => loads(1) >= 2, "last page and neighbor");
    assert(commits.reduce((sum, c) => sum + c.bytes, 0) < 40_000);
    for (const [button, pages] of [["First",2], ["Middle",3], ["Last",2]] as const) {
      const start = await press(button);
      await until(() => loads(start) >= pages && commits.slice(start).some(c => c.commands >= 5), button + " selection");
      assert(commits.slice(start).every(c => c.bytes < 25_000));
    }
    const n = await press("Back to logs");
    await until(() => commits.slice(n).some(c => c.bytes > 6_000_000), "return to full search");
    assert.equal((await request(pid, { cmd: "info" })).errors, 0);
    console.log("Logbook · 1,000,000 records · first, middle, last, return to search");
  });
}
