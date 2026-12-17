// Use a short, fixed directory on macOS (sockaddr_un has a 104-byte path).
// Both peers verify ownership. In particular, never follow a link in /tmp.
import { lstatSync, mkdirSync } from "node:fs";
import { RequestError } from "./protocol";

const uid = process.getuid!();
export const directory = "/tmp/foreign-views-inspect-" + uid;

export function privateDirectory(path: string, create = false) {
  if (create) mkdirSync(path, { mode: 0o700, recursive: true });
  const dir = lstatSync(path, { throwIfNoEntry: false });
  if (!dir) return false;
  if (!dir.isDirectory() || dir.uid !== uid || (dir.mode & 0o077))
    throw Error("Expected an owner-only Foreign Views inspector directory");
  return true;
}

export function endpoint(pid: number, creating = false) {
  if (!Number.isSafeInteger(pid) || pid < 1 || pid > 0x7fffffff) throw Error("Invalid inspector PID");
  const path = directory + "/" + pid + ".sock";
  if (!privateDirectory(directory, creating)) throw Error("No running Foreign Views inspector");
  const file = lstatSync(path, { throwIfNoEntry: false });
  if (creating && file) throw Error("Inspector endpoint already exists");
  if (!creating && (!file?.isSocket() || file.uid !== uid || (file.mode & 0o077)))
    throw Error("No private inspector for PID " + pid);
  return path;
}

// One JSON line per connection. Retain bytes across split UTF-8 sequences.
export class Line {
  private parts: Buffer[] = [];
  private bytes = 0;
  constructor(private limit: number) {}
  read(data: Buffer): unknown | undefined {
    this.bytes += data.length;
    if (this.bytes > this.limit) throw new RequestError("Inspector message too large");
    this.parts.push(Buffer.from(data));
    const end = data.indexOf(10);
    if (end < 0) return;
    if (end !== data.length - 1) throw new RequestError("Expected one JSON line");
    try { return JSON.parse(Buffer.concat(this.parts).toString("utf8")); }
    catch { throw new RequestError("Invalid JSON"); }
  }
}

// Socket.write may accept only a prefix. Resume where it stopped on drain.
export function writer(data: Buffer, end: boolean) {
  let offset = 0;
  return (socket: Bun.Socket<unknown>) => {
    if (offset === data.length) return;
    const written = socket.write(data.subarray(offset));
    if (written < 0) return socket.terminate();
    offset += written;
    if (end && offset === data.length) socket.end();
  };
}
