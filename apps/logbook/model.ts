import type { TableRow } from "@foreign-views/appkit";
import { basename } from "node:path";
import { open } from "node:fs/promises";

export const maxRows = 100_000;
const maxSize = 12 * 1024 * 1024;
const maxLine = 32_768;
export type Level = "Info" | "Debug" | "Warning" | "Error";
export interface RecordRow extends TableRow {
  cells: [time: string, level: Level, source: string, message: string];
  raw?: string;
}
export type Log = { name: string; rows: RecordRow[] };

const examples = [
  ["Info", "Gateway", "Opened streaming connection"],
  ["Debug", "Cache", "Restored document from memory"],
  ["Info", "Worker", "Scheduled preview generation"],
  ["Info", "Storage", "Wrote preview to disk"],
  ["Warning", "Sync", "Replica is behind the primary"],
  ["Error", "Gateway", "Upstream request timed out"],
  ["Info", "Queue", "Queued request for retry"],
  ["Debug", "Worker", "Released image buffers"],
  ["Info", "Search", "Updated search index"],
  ["Info", "Gateway", "Request completed"],
  ["Debug", "Cache", "Expired unused thumbnails"],
  ["Warning", "Storage", "Approaching disk budget"],
  ["Info", "Sync", "Checkpoint committed"],
  ["Info", "Worker", "Rendered thumbnail"],
  ["Info", "Search", "Loaded ranking model"],
  ["Debug", "Queue", "Checked for scheduled tasks"],
  ["Error", "Cache", "Failed to decode thumbnail"],
  ["Info", "Storage", "Saved document revision"],
  ["Info", "Gateway", "Accepted session"],
] as const;
/** Reproduce any line independently without constructing earlier rows. */
export function sampleRow(i: number): RecordRow {
  const [level, source, message] = examples[i % examples.length];
  const time = new Date(36_505_120 + i * 267).toISOString().slice(11,23);
  return { id: String(i + 1), cells: [time, level, source, message] };
}
export function sample(count = maxRows): Log {
  if (!Number.isInteger(count) || count < 1 || count > maxRows) throw RangeError("Invalid sample size");
  return { name: "Studio · sample", rows: Array.from({ length: count }, (_, i) => sampleRow(i)) };
}

function recordFromLine(raw: string, id: string): RecordRow {
  if (raw.length > maxLine) throw Error("Line " + id + " exceeds 32,768 characters.");
  let obj: Record<string, unknown> = {};
  if (raw.trimStart().startsWith("{")) {
    try { obj = JSON.parse(raw); } catch { /* A partial JSON line is still useful in the reader. */ }
  }
  const first = (...fields: string[]) => {
    for (const key of fields) {
      const v = obj[key];
      if (typeof v === "string" && v.trim()) return v.toWellFormed();
      if (typeof v === "number") return String(v);
    }
  };
  const text = first("message", "msg", "event") ?? raw;
  const clock = first("timestamp", "time", "ts") ?? raw;
  const stamp = clock.match(/\d\d:\d\d:\d\d(?:[.,]\d{1,3})?/)?.[0] ?? (clock === raw ? "Line " + id : clock.slice(0,12).toWellFormed());
  const severity = first("level", "severity", "type") ?? raw;
  const level = /\b(error|err|fatal|critical|fault|panic)\b/i.test(severity) ? "Error"
    : /\b(warn|warning)\b/i.test(severity) ? "Warning"
    : /\b(debug|trace|verbose)\b/i.test(severity) ? "Debug" : "Info";
  const source = first("service", "source", "module", "logger", "subsystem") ?? "Local";
  return { id, cells: [stamp, level, source, text.replace(/\s+/g, " ")], raw };
}

export function parseLog(bytes: Uint8Array, name: string): Log {
  if (bytes.length > maxSize) throw Error("Choose a log up to 12 MiB.");
  let text: string;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { throw Error("Expected a UTF-8 log or JSON Lines file."); }
  if (text.includes("\0")) throw Error("Choose a text file without binary data.");
  const rows: RecordRow[] = [];
  let line = 0;
  for (const { 0: raw } of text.matchAll(/[^\r\n]*(?:\r\n?|\n|$)/g)) {
    line++;
    const value = raw.replace(/[\r\n]+$/, "");
    if (!value.trim()) continue;
    if (rows.length === maxRows) throw Error("Choose a file with up to 100,000 entries.");
    rows.push(recordFromLine(value, String(line)));
  }
  if (!rows.length) throw Error("The selected log is empty.");
  return { name, rows };
}

export async function readLog(path: string) {
  const file = await open(path, "r").catch(() => { throw Error("Couldn’t open the selected file."); });
  try {
    const stat = await file.stat();
    if (!stat.isFile()) throw Error("Choose a regular file.");
    if (stat.size > maxSize) throw Error("Choose a log up to 12 MiB.");
    // Bound the read even if another process appends to the log.
    const bytes = new Uint8Array(stat.size);
    let pos = 0;
    while (pos < bytes.length) {
      const { bytesRead } = await file.read(bytes, pos, bytes.length - pos, pos);
      if (!bytesRead) break;
      pos += bytesRead;
    }
    return parseLog(bytes.subarray(0, pos), basename(path));
  } catch (error) {
    // Avoid logging the absolute path of a user-selected file.
    if (error instanceof Error && !("code" in error)) throw error;
    throw Error("Couldn’t read this file.");
  } finally { await file.close(); }
}

export function detail(row: RecordRow) {
  if (row.raw != null) {
    if (row.raw.trimStart().startsWith("{")) {
      try {
        const pretty = JSON.stringify(JSON.parse(row.raw), null, 2);
        return pretty.length <= maxLine ? pretty : row.raw;
      } catch { /* fall through */ }
    }
    return row.raw;
  }
  const [time, level, service, message] = row.cells;
  const n = Number(row.id);
  return JSON.stringify({
    time, level, service, message,
    request: "req_" + (0x41ed20 + Math.floor((n - 1) / 8)).toString(16),
    duration_ms: level === "Error" ? 5000 : (n * 127) % 360 + 10,
    region: ["SFO", "PDX", "ORD"][Math.floor((n - 1) / 8) % 3],
    worker: "studio-" + ((n * 53) % 9 + 1),
  }, null, 2);
}
