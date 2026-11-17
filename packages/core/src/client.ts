// The client exists while the SDK is on. It holds the options, the facts about
// this process (the resource) and the transport, and turns a capture into an
// envelope. What differs between Node and the browser comes in a Platform.

import { debug, describe, warnOnce } from "./debug";
import type { Dsn } from "./dsn";
import { exceptionValues, MAX_VALUE, type ToFrame, truncate } from "./event";
import type { Env, Resolved } from "./options";
import type { Envelope, Event, Hint, Level, Resource } from "./protocol";
import { currentScope, LEVELS, type ScopeStorage, scopeFor } from "./scope";
import { type Connection, ConsoleTransport, HttpTransport, type Transport } from "./transport";

export interface Platform {
  platform: Event["platform"];
  sdk: Envelope["sdk"];
  env: Env;
  resource(options: Resolved): Resource;
  frame: ToFrame;
  scopes: ScopeStorage;
  connect(endpoint: string): Connection;
}

// The same error is sent once: captureException(e) then `throw e` would
// otherwise be reported again as uncaught. Kept across init calls.
const captured = new WeakSet<object>();

export class Client {
  readonly transport: Transport;
  private readonly head: Omit<Envelope, "items">;

  constructor(
    readonly options: Resolved,
    dsn: Dsn | undefined,
    private readonly platform: Platform,
  ) {
    const { sdk } = platform;
    this.transport =
      options.transport === "console" || !dsn
        ? new ConsoleTransport()
        : new HttpTransport(
            platform.connect(dsn.endpoint),
            {
              "Content-Type": "application/json",
              "X-Zapfault-Key": dsn.publicKey,
              "User-Agent": `${sdk.name}/${sdk.version}`,
            },
            options.maxQueueSize,
          );
    const resource = Object.entries(platform.resource(options)).filter(([, v]) => v);
    this.head = { protocol: 1, sdk, resource: Object.fromEntries(resource) };
  }

  captureMessage(message: string, level: Level): string | undefined {
    if (!this.sampled()) return undefined;
    if (!LEVELS.includes(level)) {
      debug(`unknown level "${level}", using "info"`);
      level = "info";
    }
    const event = this.event(level);
    event.message = truncate(message, MAX_VALUE);
    if (message.length > MAX_VALUE) event._meta = { message: { truncated_from: message.length } };
    currentScope().apply(event);
    return this.send(event, {});
  }

  captureException(error: unknown, mechanism: string, handled: boolean): string | undefined {
    if (typeof error === "object" && error !== null) {
      if (captured.has(error)) {
        debug("exception already captured");
        return undefined;
      }
      captured.add(error);
    }
    if (!this.sampled()) return undefined;
    const values = exceptionValues(error, this.platform.frame);
    const last = values[values.length - 1];
    if (last) last.mechanism = { type: mechanism, handled };
    const event = this.event("error");
    event.exception = { values };
    scopeFor(error).apply(event);
    return this.send(event, { originalException: error });
  }

  private sampled(): boolean {
    if (Math.random() < this.options.sampleRate) return true;
    debug("event dropped by sampleRate");
    return false;
  }

  private event(level: Level): Event {
    return {
      type: "error",
      event_id: eventId(),
      timestamp: new Date().toISOString(),
      level,
      platform: this.platform.platform,
    };
  }

  private send(event: Event, hint: Hint): string | undefined {
    const { beforeSend } = this.options;
    if (beforeSend) {
      let kept: Event | null;
      try {
        kept = beforeSend(event, hint);
      } catch (error) {
        warnOnce(`beforeSend threw, the event was dropped: ${describe(error)}`);
        return undefined;
      }
      if (!kept) {
        debug("event dropped by beforeSend");
        return undefined;
      }
      event = kept;
    }
    this.transport.send({ ...this.head, items: [event] });
    return event.event_id;
  }
}

function eventId(): string {
  const crypto = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (crypto?.randomUUID) return crypto.randomUUID().replace(/-/g, "");
  let id = ""; // Node 18 has no global crypto
  for (let i = 0; i < 32; i++) id += Math.floor(Math.random() * 16).toString(16);
  return id;
}
