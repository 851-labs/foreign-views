import { parseArgs } from "node:util";
import {
  listInspectors, request, type Info, type Bridge, type Dashboard, type Sample,
  type EventLog, type Row, type Detail,
} from "@foreign-views/core/inspect/client";

const help = `Foreign Views inspector  •  local development windows

  FOREIGN_VIEWS_INSPECT=1 bun run dev
  bun run inspect <command> [--pid PID] [--json]
  bun run start inspector       Open the native viewer

  list                          Discover running inspectors
  watch                         Live dashboard (one sample in pipes or JSON)
  tree [--kind K] [--search S]  Mounted elements in display order
  node ID                       Bounds, source, properties and actions
  hit X Y                       Inspect at a point from the top left
  explain [BATCH]               Connect an input batch to its commits
  bridge                        Commit timings and changes by element ID
  frames                        JS event pump timings and reported Metal FPS
  events                        Input history and dispatch timings

With FOREIGN_VIEWS_INSPECT_ACTIONS=1 on the app
  press ID                      Activate a button or action
  text ID VALUE                 Edit a field, using demo data only
  submit ID                     Send Return to a field
  toggle ID on|off              Set a switch
  slider ID NUMBER              Set a slider within its range

--limit N sets the page size or history length (1–250).
--offset N skips matching tree rows. Use -- before negative values.
Set FOREIGN_VIEWS_INSPECT_LABELS=1 on the app to show control labels.
Launch with --inspect-sources to include TSX filenames and positions.
`;

const ms = (n: number) => n.toFixed(2) + " ms";
const clock = (n: number) => (n / 1000).toFixed(2).padStart(8) + "s";
const last = <T>(items: T[], count: number) => items.slice(-count).reverse();

function identity(info: Info) {
  const name = info.title ? "  " + JSON.stringify(info.title) : "";
  return `${info.pid}  ${info.renderer}${name}  ·  ${info.nodes} nodes  ·  ${info.commits} commits  ·  ` +
    `${info.errors} errors  ·  ${info.actions ? "actions enabled" : "read only"}  ·  labels ${info.labels ? "on" : "off"}`;
}

function element(node: Row) {
  const status = [node.disabled && "disabled", node.hidden && "hidden", ...node.actions].filter(Boolean);
  return `#${node.id} ${node.kind}` + (node.label ? `  ${JSON.stringify(node.label)}` : "") +
    (status.length ? "  ·  " + status.join(" ") : "");
}

function detail(node: Detail) {
  return [
    element(node),
    ...(node.source ? [node.source.file + ":" + node.source.line + ":" + node.source.column] : []),
    ...(node.bounds ? [`Bounds (${node.bounds.x}, ${node.bounds.y}) · ${node.bounds.width} × ${node.bounds.height} pt`] : []),
    `Parent ${node.parent === null ? "—" : "#" + node.parent}  ·  ${node.children} children`,
    ...Object.entries(node.props).map(([k,v]) => "  " + k.padEnd(14) + v),
  ].join("\n");
}

function history(recent: Bridge["recent"], count = recent.length) {
  return last(recent, count).map(c => {
    const changes = c.changes.map(x => `${x.op} #${x.id}` + (x.keys.length ? "." + x.keys.join(",") : ""));
    if (c.commands > changes.length) changes.push(`+${c.commands - changes.length} more`);
    const life = c.lifetime;
    if (life && (life.mounts || life.unmounts)) {
      changes.push(`${life.mounts} mounted · ${life.unmounts} unmounted`);
      for (const pair of life.replaced) changes.push(`#${pair.old} → #${pair.next} under #${pair.parent}`);
    }
    const origin = c.batch ? "  input " + c.batch : "";
    return `${clock(c.atMs)}  #${c.seq}${origin}  ${c.bytes} B  ${ms(c.encodeMs + c.nativeMs)}  ${changes.join("  ")}`;
  });
}
function commits(b: Bridge, count = b.recent.length) {
  return [
    `${b.bytes} B  ·  ${b.commands} commands  ·  ${b.properties} props  ·  ${ms(b.encodeMs)} encode  ·  ${ms(b.nativeMs)} native`,
    ...history(b.recent, count),
  ].join("\n");
}

function frames(f: Sample) {
  const metal = f.fps === undefined ? "no Metal sample" : `Metal #${f.metalId}  ${f.fps.toFixed(1)} FPS`;
  const scale = Math.max(1, f.maxMs);
  const bars = f.recent.slice(-60).map(n => "▁▂▃▄▅▆▇█"[Math.min(7, Math.floor(8 * n / scale))]).join("");
  return [
    `${f.pumps} pumps  ·  ${ms(f.pumpMs)} mean  ·  ${ms(f.p95Ms)} p95  ·  ${ms(f.maxMs)} max`,
    `${metal}  ${bars}`,
  ].join("\n");
}

function inputs(log: EventLog, count = log.recent.length) {
  return [
    `${log.count} events  ·  ${ms(log.dispatchMs)} total dispatch`,
    ...last(log.recent, count).map(e =>
      `${clock(e.atMs)}  #${e.id} ${e.event}  ·  ${e.source}  ·  ${ms(e.batchMs)} batch ${e.batch ?? "—"}  ·  ${e.bytes ?? 0} B`),
  ].join("\n");
}

function dashboard(d: Dashboard, live: boolean) {
  const count = live ? Math.max(1, Math.floor((process.stdout.rows - 14) / 2)) : 5;
  const title = (name: string) => live ? `\x1b[1;36m${name}\x1b[0m` : name;
  const app = d.info;
  const lines = [
    title("FOREIGN VIEWS") + `   ${app.pid}  ${app.renderer}  ·  ${app.actions ? "actions enabled" : "read only"}` +
      (app.title ? "  ·  " + app.title : ""),
    `${app.nodes} nodes  ·  ${app.commits} commits  ·  ${app.errors} errors  ·  ${Math.floor(app.uptimeMs / 1000)}s uptime`,
    "", title("JS event pump"), frames(d.frames),
    "", title("Bridge"), commits(d.bridge, count),
    "", title("Input"), inputs(d.events, count),
  ];
  if (!live) return lines.join("\n");
  // Keep long commit summaries from scrolling the terminal between redraws.
  const width = Math.max(10, process.stdout.columns - 1);
  return lines.join("\n").split("\n").slice(0, Math.max(1, process.stdout.rows - 2)).map(line =>
    Bun.stringWidth(line) <= width ? line :
      Bun.wrapAnsi(line, width - 1, { hard: true, trim: false }).split("\n")[0] + "…"
  ).join("\n");
}

async function watch(pid: number, limit: number, json: boolean) {
  const read = () => request(pid, { cmd: "watch", limit });
  if (json || !process.stdin.isTTY || !process.stdout.isTTY) {
    const result = await read();
    console.log(json ? JSON.stringify(result) : dashboard(result, false));
    return;
  }
  let paused = false, done = false;
  const stop = () => { done = true; };
  const key = (data: Buffer) => {
    if (["q", "\x03", "\x04"].includes(data.toString())) done = true;
    if (data.toString() === " ") paused = !paused;
  };
  process.stdin.setRawMode(true);
  process.stdin.on("data", key);
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  process.stdout.write("\x1b[?1049h\x1b[?25l");
  try {
    let result = await read();
    while (!done) {
      const footer = paused ? "Paused    Space resume    q exit" : "Live    Space pause    q exit";
      process.stdout.write("\x1b[H\x1b[2J" + dashboard(result, true) + "\n\n" + footer);
      await Bun.sleep(500);
      if (!paused && !done) result = await read();
    }
  } finally {
    process.off("SIGTERM", stop);
    process.off("SIGINT", stop);
    process.stdin.off("data", key);
    process.stdin.setRawMode(false);
    process.stdin.pause();
    process.stdout.write("\x1b[?25h\x1b[?1049l");
  }
}

function integer(value: string | undefined, name: string, min = 0, max = 0xffffffff) {
  if (!value || !/^\d+$/.test(value) || +value < min || +value > max) throw Error("Invalid " + name);
  return +value;
}

async function main() {
  const { positionals, values } = parseArgs({
    args: process.argv.slice(2), allowPositionals: true,
    options: {
      help: { type: "boolean", short: "h" }, json: { type: "boolean" },
      pid: { type: "string" }, limit: { type: "string" },
      offset: { type: "string" }, kind: { type: "string" }, search: { type: "string" },
    },
  });
  const [cmd, idArg, value] = positionals;
  const json = !!values.json;
  if (values.help || !cmd || cmd === "help") return console.log(help);
  const show = (data: unknown, format: () => string) => console.log(json ? JSON.stringify(data) : format());
  const needsID = ["node", "press", "submit", "text", "slider", "toggle"].includes(cmd);
  const needsValue = ["text", "slider", "toggle"].includes(cmd);
  if (!needsID && !["list", "watch", "tree", "bridge", "frames", "events", "hit", "explain"].includes(cmd))
    throw Error("Unknown command. Run bun run inspect --help");
  if (cmd === "hit" && (positionals.length !== 3 || [idArg, value].some(s => !s.trim() || !Number.isFinite(+s))))
    throw Error("Expected hit X Y");
  if (cmd === "explain" && positionals.length > 2) throw Error("Expected explain [BATCH]");
  if (cmd !== "hit" && cmd !== "explain" && positionals.length !== 1 + +needsID + +needsValue) throw Error("Expected " + cmd +
    (needsID ? " ID" : "") + (needsValue ? " VALUE" : ""));
  if (cmd !== "tree" && (values.search !== undefined || values.kind !== undefined || values.offset !== undefined))
    throw Error("--search, --kind and --offset only apply to tree");
  const id = needsID ? integer(idArg, "element ID") : 0;
  const limit = values.limit === undefined ? undefined : integer(values.limit, "limit (1–250)", 1, 250);
  const offset = integer(values.offset ?? "0", "offset");
  let pid = values.pid === undefined ? undefined : integer(values.pid, "PID", 1);
  if (pid === undefined || cmd === "list") {
    const apps = (await listInspectors()).filter(app => pid === undefined || pid === app.pid);
    const summary = () => apps.map(identity).join("\n") || "No inspectors. Launch with FOREIGN_VIEWS_INSPECT=1 bun run dev";
    if (cmd === "list") return show(apps, summary);
    if (!apps.length) throw Error(summary());
    if (apps.length > 1) throw Error("Choose --pid PID\n" + summary());
    pid = apps[0].pid;
  }
  switch (cmd) {
    case "watch": return watch(pid, limit ?? 60, json);
    case "tree": {
      const page = await request(pid, { cmd, offset, limit, kind: values.kind, search: values.search });
      return show(page, () => [
        ...page.nodes.map(row => "  ".repeat(Math.min(30, row.depth)) + element(row)),
        `${page.nodes.length} of ${page.total} elements` +
          (offset + page.nodes.length < page.total ? "  ·  next --offset " + (offset + page.nodes.length) : ""),
      ].join("\n"));
    }
    case "node": {
      const row = await request(pid, { cmd, id });
      return show(row, () => detail(row));
    }
    case "hit": {
      const row = await request(pid, { cmd, x: +idArg, y: +value });
      return show(row, () => detail(row));
    }
    case "explain": {
      const result = await request(pid, { cmd, batch: idArg === undefined ? undefined : integer(idArg, "batch", 1) });
      return show(result, () => [
        `Batch ${result.batch} · ${result.bytes} B · ${result.commits.length} synchronous commits`,
        ...result.events.map(e => `  ${e.source} ${e.event} on #${e.id}`),
        ...history(result.commits),
        ...(result.truncated ? ["Some events or commits left the history window."] : []),
      ].join("\n"));
    }
    case "bridge": {
      const result = await request(pid, { cmd, limit });
      return show(result, () => commits(result));
    }
    case "frames": {
      const result = await request(pid, { cmd, limit });
      return show(result, () => frames(result));
    }
    case "events": {
      const result = await request(pid, { cmd, limit });
      return show(result, () => inputs(result));
    }
    case "press": case "submit": case "toggle": case "slider": case "text": {
      if (cmd === "toggle" && !["on", "off"].includes(value)) throw Error("Expected on or off");
      if (cmd === "slider" && (!value.trim() || !Number.isFinite(+value))) throw Error("Expected a finite number");
      const result = await request(pid, { cmd, id,
        value: cmd === "toggle" ? value === "on" : cmd === "slider" ? +value : value });
      return show(result, () => `Sent ${cmd} to #${id}`);
    }
  }
}

if (import.meta.main) {
  try { await main(); }
  catch (error) {
    console.error(error instanceof Error ? error.message : "Inspector failed");
    process.exitCode = 1;
  }
}
