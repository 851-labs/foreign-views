import type { Info, Query, Response } from "./protocol";
export type * from "./protocol";
import { readdirSync } from "node:fs";
import { directory, endpoint, Line, privateDirectory, writer } from "./socket";
import { maxRequest, maxResponse } from "./protocol";

export async function request<Q extends Query>(pid: number, query: Q): Promise<Response<Q>> {
  const unix = endpoint(pid);
  const data = Buffer.from(JSON.stringify(query) + "\n");
  if (data.length > maxRequest) throw Error("Inspector request too large");
  const send = writer(data, false);
  const reply = new Line(maxResponse);
  return new Promise((resolve, reject) => {
    const unavailable = () => reject(Error("Inspector " + pid + " unavailable"));
    Bun.connect({
      unix,
      socket: {
        open(socket) { socket.timeout(3); send(socket); },
        drain: send,
        data(socket, chunk) {
          try {
            const line = reply.read(chunk);
            if (line === undefined) return;
            if (!line || typeof line !== "object") throw Error("Invalid inspector response");
            if ("error" in line && typeof line.error === "string") throw Error(line.error);
            if (!("result" in line)) throw Error("Missing inspector response");
            resolve(line.result as Response<Q>);
          } catch (error) { reject(error); }
          socket.end();
        },
        close: unavailable, timeout: unavailable, error: unavailable, connectError: unavailable,
      },
    }).catch(unavailable);
  });
}

export async function listInspectors(): Promise<Info[]> {
  if (!privateDirectory(directory)) return [];
  const pids = readdirSync(directory).filter(name => /^[1-9]\d*\.sock$/.test(name))
    .map(name => Number.parseInt(name, 10));
  const apps = await Promise.all(pids.map(async pid => {
    try {
      const app = await request(pid, { cmd: "info" });
      if (app.pid === pid) return app;
    } catch { /* A terminated process may have left an unreachable socket. */ }
  }));
  return apps.filter((app): app is Info => !!app).sort((a,b) => a.pid - b.pid);
}
