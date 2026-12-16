import { chmodSync, unlinkSync } from "node:fs";
import { monitor, type InspectorHost } from "./inspect/monitor";
import { maxRequest, maxResponse, RequestError } from "./inspect/protocol";
import { endpoint, Line, writer } from "./inspect/socket";

interface Peer { line: Line; send?: ReturnType<typeof writer> }

// Loaded by the dev runtime only. There is no TCP listener, HTTP handler or
// free-form code execution. A request is a single bounded JSON command.
export function startInspector(host: InspectorHost) {
  if (process.env.NODE_ENV === "production" || process.env.FOREIGN_VIEWS_INSPECT !== "1" ||
      import.meta.dir.startsWith("/$bunfs/")) return;
  const { query, ...hooks } = monitor(host,
    process.env.FOREIGN_VIEWS_INSPECT_ACTIONS === "1", process.env.FOREIGN_VIEWS_INSPECT_LABELS === "1",
    process.env.FOREIGN_VIEWS_INSPECT_SOURCES === "1");
  try {
    const unix = endpoint(process.pid, true);
    const server = Bun.listen<Peer>({
      unix,
      socket: {
        open(socket) {
          socket.data = { line: new Line(maxRequest) };
          socket.timeout(3);
        },
        data(socket, bytes) {
          if (socket.data.send) return;
          let reply: Buffer;
          try {
            const request = socket.data.line.read(bytes);
            if (request === undefined) return;
            reply = Buffer.from(JSON.stringify({ result: query(request) }) + "\n");
            if (reply.length > maxResponse) throw new RequestError("Response too large. Reduce --limit");
          } catch (err) {
            const error = err instanceof RequestError ? err.message : "Inspector request failed";
            reply = Buffer.from(JSON.stringify({ error }) + "\n");
          }
          socket.data.send = writer(reply, true);
          socket.data.send(socket);
        },
        drain(socket) { socket.data.send?.(socket); },
        error(socket) { socket.terminate(); },
      },
    });
    let closed = false;
    function close() {
      if (closed) return;
      closed = true;
      process.off("exit", close);
      server.stop(true);
      try { unlinkSync(unix); } catch { /* Bun may have already removed the socket. */ }
    }
    try { chmodSync(unix, 0o600); }
    catch (error) { close(); throw error; }
    server.unref();
    process.once("exit", close);
    return { ...hooks, close };
  } catch {
    // A busy or unusable endpoint should not prevent the user opening a window.
    console.warn("Foreign Views inspector unavailable. Check private socket permissions or an existing listener.");
  }
}
