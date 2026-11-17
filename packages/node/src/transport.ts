// Node's side of sending: one kept-open connection. The first event opens it,
// events within 30 s reuse it (one TLS handshake per burst, not per event),
// and after 30 quiet seconds Node closes it; nothing opens until the next
// event. Its socket never keeps the process alive.

import http from "node:http";
import https from "node:https";
import type { Socket } from "node:net";
import { Worker } from "node:worker_threads";
import zlib from "node:zlib";
import { type Connection, debug, type Response } from "@zapfault/core";
import { version } from "../package.json";

const TIMEOUT = 5_000;
const IDLE_CLOSE = 30_000; // the server closes after 60 s, so normally the SDK does it
const MAX_AGE = 300_000; // and a new one at least this often, so it follows DNS and load balancers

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
            retryAfter: res.headers["retry-after"],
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
      const { body, headers: sent } = encode(text, headers);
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
    sendNow(bodies, headers, timeout) {
      const done = new Int32Array(new SharedArrayBuffer(4));
      const requests = bodies.map((text) => encode(text, headers));
      const worker = new Worker(SEND_NOW, { eval: true, workerData: { url: endpoint, requests, done } });
      worker.unref();
      if (Atomics.wait(done, 0, 0, timeout) === "timed-out")
        debug("exiting before every event was sent (shutdownTimeout)");
    },
  };
}

function encode(
  text: string,
  headers: Record<string, string>,
): { body: Buffer; headers: Record<string, string> } {
  let body: Buffer = Buffer.from(text);
  const sent: Record<string, string> = { ...headers, "User-Agent": `zapfault.node/${version}` };
  if (body.length > 1024) {
    body = zlib.gzipSync(body);
    sent["Content-Encoding"] = "gzip";
  }
  sent["Content-Length"] = String(body.length);
  return { body, headers: sent };
}

// The process is about to exit, so its event loop never runs again: a worker
// thread sends while this thread waits for it (Atomics.wait).
const SEND_NOW = `
const { workerData: { url, requests, done } } = require("node:worker_threads");
const lib = require(url.startsWith("https:") ? "node:https" : "node:http");
let left = requests.length;
const finish = () => { if (--left === 0) { Atomics.store(done, 0, 1); Atomics.notify(done, 0); } };
for (const { body, headers } of requests) {
  const req = lib.request(url, { method: "POST", headers }, (res) => { res.resume(); res.on("end", finish); });
  req.on("error", finish);
  req.end(body);
}`;
