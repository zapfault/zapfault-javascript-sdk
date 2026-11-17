// Node's servers, wrapped once per process (core/src/patch.ts has the rules).

import http, { type IncomingMessage } from "node:http";
import https from "node:https";
import { isPatched, mark, requestScope } from "@zapfault/core";
import { fillRequest, startRequest } from "./request";

/** Each incoming request runs in its own scope: Express, Fastify and Koa run on these servers. */
export function patchServers(): void {
  for (const proto of [http.Server.prototype, https.Server.prototype]) {
    const emit = proto.emit as (event: string | symbol, ...args: unknown[]) => boolean;
    if (isPatched(emit)) continue;
    const wrapped = function (this: unknown, event: string | symbol, ...args: unknown[]): boolean {
      if (event !== "request") return emit.call(this, event, ...args);
      const req = args[0] as IncomingMessage;
      startRequest(req);
      return requestScope(
        () => emit.call(this, event, ...args),
        (item) => fillRequest(req, item),
      );
    };
    mark(wrapped);
    proto.emit = wrapped;
  }
}
