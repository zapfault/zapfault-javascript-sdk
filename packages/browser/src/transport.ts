// The browser's side of sending: fetch, as a "simple" CORS request (text/plain,
// the key in the query string), so the browser never first asks the server
// with a preflight, and with keepalive, so a request on its way survives the
// page being closed. That leaves out gzip: Content-Encoding would need the
// preflight.

import type { Connection } from "@zapfault/core";

const TIMEOUT = 5_000;
const KEEPALIVE_MAX = 60_000; // browsers allow 64 KB of keepalive bodies in flight

export function connect(endpoint: string): Connection {
  const send = (text: string, headers: Record<string, string>, keepalive?: boolean) => {
    const body = new TextEncoder().encode(text);
    return fetch(`${endpoint}?key=${encodeURIComponent(headers["X-Zapfault-Key"] ?? "")}`, {
      method: "POST",
      body,
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      keepalive: keepalive ?? body.length < KEEPALIVE_MAX,
      credentials: "omit",
      signal: AbortSignal.timeout?.(TIMEOUT),
    });
  };
  return {
    async post(text, headers) {
      const res = await send(text, headers);
      return { status: res.status, detail: await res.text(), retryAfter: res.headers.get("Retry-After") };
    },
    close() {},
    sendNow(bodies, headers) {
      for (const text of bodies) send(text, headers, true).catch(() => {});
    },
  };
}
