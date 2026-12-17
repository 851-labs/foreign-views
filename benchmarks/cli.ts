import { resolve } from "node:path";

function suite(file: string, summary: string, options: { flags?: string[]; display?: boolean; production?: boolean } = {}) {
  const { flags = [], display = false, production = true } = options;
  return { source: "benchmarks/" + file, summary, flags, usage: flags.map(flag => "[" + flag + "]").join(" "), display, production };
}

export const benchmarks = {
  "": suite("run.tsx", "Measure React packet encoding, Swift model updates and Relay lists."),
  compare: suite("compare.ts", "Compare React and Solid on the same Pulse actions."),
  static: suite("static/run.ts", "Compare Pulse with and without static templates."),
  paging: suite("paging.ts", "Compare full Logbook snapshots with paged reads."),
  edits: suite("edits.ts", "Measure single-row edits in three Logbook table sizes."),
  recycling: suite("recycling.tsx", "Compare Mail tables with and without AppKit view reuse."),
  size: suite("bundle-size/run.ts", "Measure signed TinyWindow and Mail apps across runtimes.", { production: false }),
  desktop: suite("desktop/run.ts", "Compare sizes and build times for seven Pulse apps.", {
    production: false, flags: ["--smoke"],
  }),
  launch: suite("launch/run.ts", "Measure window launch, text appearance and idle resources.", {
    display: true, flags: ["--jsc", "--smoke"],
  }),
  pulse: suite("pulse/run.ts", "Measure Pulse edits and playback in native windows.", {
    display: true, flags: ["--jsc", "--smoke", "--frames"],
  }),
  mail: suite("mail/run.ts", "Compare scrolling and selection in SwiftUI and AppKit lists.", {
    display: true, flags: ["--rounds=N", "--frames"],
  }),
  embedded: suite("embedded/run.ts", "Compare a Bun window with a Swift-hosted counter.", {
    display: true, flags: ["--rounds=N", "--settled", "--frames"],
  }),
};
export type BenchmarkName = keyof typeof benchmarks;

function describe(name: string, benchmark: typeof benchmarks[BenchmarkName]) {
  const command = ["bun run bench", name, benchmark.usage].filter(Boolean).join(" ");
  return command + "\n  " + benchmark.summary + (benchmark.display ? " Requires a dedicated display." : "");
}

function help() {
  console.log("Usage: bun run bench [name] [options]\n");
  for (const [name, benchmark] of Object.entries(benchmarks)) console.log(describe(name, benchmark));
  console.log("\nUse FOREIGN_VIEWS_VISIBLE_TESTS=1 only in a dedicated macOS session.");
}

async function main([name = "", ...args]: string[]) {
  if (name === "--help" || name === "-h" || name === "--list") {
    help();
    return 0;
  }
  if (!Object.hasOwn(benchmarks, name)) {
    console.error("Unknown benchmark " + JSON.stringify(name) + ". Run bun run bench --list to see available names.");
    return 1;
  }
  const benchmark = benchmarks[name as BenchmarkName];
  if (args.includes("--help") || args.includes("-h")) {
    console.log(describe(name, benchmark));
    return 0;
  }
  for (const arg of args) {
    if (arg.startsWith("--rounds=") && benchmark.flags.includes("--rounds=N")) {
      const rounds = Number(arg.match(/^--rounds=(\d+)$/)?.[1]);
      if (rounds >= 1 && rounds <= 100) continue;
      console.error("Choose --rounds=1 through --rounds=100.");
    } else if (benchmark.flags.includes(arg)) continue;
    else console.error("Unknown option " + JSON.stringify(arg) + ".");
    console.error(describe(name, benchmark));
    return 1;
  }

  // Set NODE_ENV before the runner loads React. Desktop and size inherit it.
  const child = Bun.spawn([process.execPath, benchmark.source, ...args], {
    cwd: resolve(import.meta.dir, ".."),
    env: benchmark.production ? { ...process.env, NODE_ENV: "production" } : process.env,
    stdin: "inherit", stdout: "inherit", stderr: "inherit",
  });
  return child.exited;
}

if (import.meta.main) process.exitCode = await main(process.argv.slice(2));
