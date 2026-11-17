// What the SDK wraps in Node, once per process; each wrapper checks at call
// time whether it is on. The original is always called with the same
// arguments, and what it returns or throws is passed on unchanged.

import http from "node:http";
import https from "node:https";
import { format } from "node:util";
import {
  addBreadcrumb,
  debug,
  describe,
  getClient,
  isWriting,
  type Level,
  requestScope,
} from "@zapfault/core";

const PATCHED = Symbol.for("zapfault.patched");

type Patchable = Record<string, unknown> & { [PATCHED]?: true };

/** Each incoming request runs in its own scope: Express, Fastify and Koa run on these servers. */
export function patchServers(): void {
  for (const proto of [http.Server.prototype, https.Server.prototype]) {
    const emit = proto.emit as ((event: string | symbol, ...args: unknown[]) => boolean) & Patchable;
    if (emit[PATCHED]) continue;
    const wrapped = function (this: unknown, event: string | symbol, ...args: unknown[]): boolean {
      if (event !== "request") return emit.call(this, event, ...args);
      return requestScope(() => emit.call(this, event, ...args));
    };
    mark(wrapped);
    proto.emit = wrapped;
  }
}

const CONSOLE: Array<["log" | "info" | "warn" | "error", Level]> = [
  ["log", "info"],
  ["info", "info"],
  ["warn", "warning"],
  ["error", "error"],
];

/** console.log, info, warn and error become breadcrumbs; what they print is unchanged. */
export function patchConsole(): void {
  for (const [method, level] of CONSOLE) {
    const original = console[method] as ((...args: unknown[]) => unknown) & Patchable;
    if (original[PATCHED]) continue;
    const wrapped = function (this: unknown, ...args: unknown[]): unknown {
      if (getClient()?.options.consoleBreadcrumbs && !isWriting()) {
        try {
          addBreadcrumb({ message: format(...args), category: "console", level, type: "log" });
        } catch (error) {
          debug(`console breadcrumb failed: ${describe(error)}`);
        }
      }
      return original.apply(this, args);
    };
    mark(wrapped);
    console[method] = wrapped;
  }
}

function mark(fn: object): void {
  Object.defineProperty(fn, PATCHED, { value: true });
}
