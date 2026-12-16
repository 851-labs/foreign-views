import "../windows/observe";
import { dlopen } from "bun:ffi";
import { resolve } from "node:path";
import { openRuntime, type RendererRoot, type Submit, type WindowOptions } from "@foreign-views/core";

// Attach to the existing post-commit hook before rendering. Keep this one
// scalar FFI call outside the measured encoder and host application times.
export function record<V>(options: WindowOptions, create: (submit:Submit,report:(e:unknown)=>void)=>RendererRoot<V>,
    renderer:"react"|"solid", view:V) {
  const lib = dlopen(resolve(process.execPath,"../../Frameworks/libWindowProbe.dylib"),{
    fv_commit:{args:["u32","u32","u32","u32","f64","f64"],returns:"void"},
  });
  let root!: RendererRoot<V>;
  const app = openRuntime({...options,title:"Window Benchmark"}, (commit,report)=>root=create(commit,report),renderer);
  const previous = root.tree.onCommit;
  root.tree.onCommit = (stats,packet,lifetime) => {
    const {bytes,commands,nodes,properties,encodeMs,nativeMs} = stats;
    lib.symbols.fv_commit(bytes,commands,nodes,properties,encodeMs,nativeMs);
    previous?.(stats,packet,lifetime);
  };
  app.render(view);
  return app;
}
