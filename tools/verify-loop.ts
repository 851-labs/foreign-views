import { dlopen } from "bun:ffi";
import { strict as assert } from "node:assert";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { $ } from "bun";
import { column, launch, NSButton, NSSearchField, NSWindow } from "@foreign-views/appkit";

const mode = process.argv[2];
if (mode) {
  const worker = mode !== "direct";
  if (Bun.isMainThread && (mode === "worker" || mode === "direct")) {
    const probe = dlopen(process.argv[3], { verify_loop: { args: ["i32"], returns: "void" } });
    probe.symbols.verify_loop(+worker);
  }

  const open = () => {
    const window = new NSWindow({ title:"Event loop test", width:320, height:180 });
    let count = 0;
    const button = new NSButton({ title:"Count 0", onPress: () => {
      button.set({ title:"Count " + ++count });
    } });
    window.contentView = column([new NSSearchField({value:"window"}), button], {spacing:12,padding:24});
    if (mode === "term") setTimeout(() => process.kill(process.pid, "SIGTERM"), 740);
    if (mode === "exit") setTimeout(() => process.exit(37), 740);
    return window;
  };
  if (worker) launch(open);
  else open();
} else {
  const dir = await mkdtemp(join(tmpdir(), "fv-event-loop-"));
  try {
    const lib = join(dir,"Probe.dylib");
    await $`xcrun --sdk macosx swiftc -swift-version 6 -emit-library tools/VerifyLoop.swift -o ${lib}`;
    for (const variant of ["worker","direct","exit","term"]) {
      const child = Bun.spawn([process.execPath, import.meta.path, variant, lib], {
        env: { ...process.env, FOREIGN_VIEWS_TRACE:"1", FOREIGN_VIEWS_SNAPSHOT:"", FOREIGN_VIEWS_INSPECT:"0" },
        stdout:"pipe", stderr:"pipe",
      });
      const timeout = setTimeout(() => child.kill("SIGKILL"), 14_000);
      try {
        const [code, stdout, stderr] = await Promise.all([
          child.exited, new Response(child.stdout).text(), new Response(child.stderr).text(),
        ]);
        const commits = stdout.split("\n").filter(line => line.startsWith("commit "))
          .map(line => JSON.parse(line.slice(7)).nodes);
        const detail = [variant,code,child.signalCode,stdout,stderr].join("\n");
        assert.equal(code, variant === "exit" ? 37 : 0, detail);
        if (variant === "exit" || variant === "term") {
          assert.deepEqual(commits, variant === "exit" ? [3] : [3,0], detail);
          console.log(variant,variant === "exit" ? "· worker exit status returned" : "· SIGTERM released the root");
        } else {
          assert.deepEqual(commits,[3,3,3,3,0], detail);
          assert.match(stdout, /Verified event loop/, detail);
          console.log(variant,"· single launch · three button updates · field selection preserved · closed");
        }
      } finally { clearTimeout(timeout); }
    }
  } finally { await rm(dir, {recursive:true,force:true}); }
}
