// Node's side of sending: one kept-open connection. The first event opens it,
// events within 30 s reuse it (one TLS handshake per burst, not per event),
// and after 30 quiet seconds Node closes it; nothing opens until the next
// event. Its socket never keeps the process alive.

import http from "node:http";
import https from "node:https";
import type { Socket } from "node:net";
import zlib from "node:zlib";
import { type Connection, debug } from "@zapfault/core";

const TIMEOUT = 5_000;
const IDLE_CLOSE = 30_000; // the server closes after 60 s, so normally the SDK does it
const MAX_AGE = 300_000; // and a new one at least this often, so it follows DNS and load balancers

type Response = { status: number; detail: string };

export function connect(endpoint: string): Connection {
  const url = new URL(endpoint);
  const lib = url.protocol === "https:" ? https : http;
  const agent = new lib.Agent({ keepAlive: true, maxSockets: 1, timeout: IDLE_CLOSE });
  const opened = new WeakMap<Socket, number>();
  // Node calls this when a request is done, to keep the socket for the next one.
  const keep = agent as unknown as { keepSocketAlive(socket: Socket): boolean };
  const keepSocketAlive = keep.keepSocketAlive.bind(agent);
  keep.keepSocketAlive = (socket) =>
    Date.now() - (opened.get(socket) ?? 0) < MAX_AGE && keepSocketAlive(socket);

  function request(body: Buffer, headers: Record<string, string>): Promise<Response & { reused: boolean }> {
    return new Promise((resolve, reject) => {
      const req = lib.request(url, { method: "POST", agent, headers, timeout: TIMEOUT }, (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk)); // all of it, or the socket can't be reused
        res.on("end", () =>
          resolve({
            status: res.statusCode ?? 0,
            detail: Buffer.concat(chunks).toString(),
            reused: req.reusedSocket,
          }),
        );
        res.on("error", reject);
      });
      req.on("socket", (socket: Socket) => {
        socket.unref();
        if (opened.has(socket)) return;
        opened.set(socket, Date.now());
        debug(`connecting to ${url.host}`);
        socket.once("close", () => debug("connection closed"));
      });
      req.on("timeout", () => req.destroy(new Error(`no answer within ${TIMEOUT / 1000} s`)));
      req.on("error", (error) => reject(Object.assign(error, { reused: req.reusedSocket })));
      req.end(body);
    });
  }

  return {
    async post(text, headers) {
      let body: Buffer = Buffer.from(text);
      const sent = { ...headers };
      if (body.length > 1024) {
        body = zlib.gzipSync(body);
        sent["Content-Encoding"] = "gzip";
      }
      sent["Content-Length"] = String(body.length);
      try {
        return await request(body, sent);
      } catch (error) {
        // A kept-open connection the server closed meanwhile fails before the
        // request gets there; that one is sent again at once on a new connection.
        const { reused, code } = error as { reused?: boolean; code?: string };
        if (!reused || (code !== "ECONNRESET" && code !== "EPIPE")) throw error;
        debug("the server had closed the kept-open connection, sending again");
        return await request(body, sent);
      }
    },
    close: () => agent.destroy(),
  };
}
