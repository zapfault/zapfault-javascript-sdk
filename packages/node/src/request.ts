// The request part of an event, read from Node's IncomingMessage when an
// error is sent. Secrets stay out, as in the Python SDK: no body, cookies or
// client IP, credential headers dropped, and values whose names look secret
// are filtered.

import type { IncomingMessage } from "node:http";
import type { TLSSocket } from "node:tls";
import { type Event, filterQuery, isSensitive, type Request } from "@zapfault/core";

// Credentials, and the client's IP as proxies forward it.
const DROPPED = new Set([
  "cookie",
  "authorization",
  "proxy-authorization",
  "x-api-key",
  "x-forwarded-for",
  "x-real-ip",
  "forwarded",
  "cf-connecting-ip",
  "true-client-ip",
]);
const MAX_URL = 8192;
const MAX_HEADER = 1024;
const MAX_HEADERS = 100;

// What Express adds to the request: the route that matched, the prefix of
// the router it is in, and the path before that router cut it.
type ExpressRequest = IncomingMessage & {
  originalUrl?: string;
  baseUrl?: string;
  route?: { path?: unknown };
};

let expressRoutes = false;
const mounts = new WeakMap<object, string>(); // a request → the prefix of its matched route's router

/** Set up by setupExpressErrorHandler. */
export function watchExpressRoutes(): void {
  expressRoutes = true;
}

// Express sets req.route while req.baseUrl is the router's prefix ("/api"),
// and puts baseUrl back before an app-level error handler runs: the prefix
// is kept when the route is set.
export function startRequest(req: ExpressRequest): void {
  if (!expressRoutes) return;
  let route: unknown;
  Object.defineProperty(req, "route", {
    configurable: true,
    enumerable: true,
    get: () => route,
    set(value: unknown) {
      route = value;
      mounts.set(req, req.baseUrl ?? "");
    },
  });
}

export function fillRequest(req: ExpressRequest, event: Event): void {
  if (!event.request) event.request = request(req);
  const path = req.route?.path;
  if (!event.route && typeof path === "string") event.route = `${req.method} ${mounts.get(req) ?? ""}${path}`;
}

function request(req: ExpressRequest): Request {
  const scheme = (req.socket as TLSSocket | undefined)?.encrypted ? "https" : "http";
  const target = req.originalUrl ?? req.url ?? "/";
  const i = target.indexOf("?");
  const path = i < 0 ? target : target.slice(0, i);
  const query = i < 0 ? "" : target.slice(i + 1);
  const out: Request = {
    method: req.method,
    url: clip(`${scheme}://${req.headers.host ?? ""}${path}`, MAX_URL),
  };
  if (query) out.query_string = clip(filterQuery(query), MAX_URL);
  const headers: Record<string, string> = {};
  let count = 0;
  for (const [name, value] of Object.entries(req.headers)) {
    if (value === undefined || DROPPED.has(name) || count >= MAX_HEADERS) continue;
    headers[titleCase(name)] = isSensitive(name) ? "[Filtered]" : clip(String(value), MAX_HEADER);
    count++;
  }
  if (count) out.headers = headers;
  return out;
}

function titleCase(name: string): string {
  return name.replace(/(^|-)([a-z])/g, (_, dash: string, c: string) => dash + c.toUpperCase());
}

function clip(text: string, limit: number): string {
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}
