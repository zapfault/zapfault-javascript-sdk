// The client exists while the SDK is on. It holds the options, the facts about
// this process (the resource) and the transport, and turns a capture into an
// envelope. What differs between Node and the browser comes in a Platform.

import { debug } from "./debug";
import type { Dsn } from "./dsn";
import type { Env, Resolved } from "./options";
import { type Connection, ConsoleTransport, HttpTransport, type Transport } from "./transport";

export interface Platform {
  platform: "node" | "browser";
  sdk: { name: string; version: string };
  env: Env;
  resource(options: Resolved): Record<string, unknown>;
  connect(endpoint: string): Connection;
}

type Item = Record<string, unknown>;

const LEVELS = ["fatal", "error", "warning", "info", "debug"];
const MAX_MESSAGE = 8192;

export class Client {
  readonly transport: Transport;
  private readonly head: Record<string, unknown>;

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

  captureMessage(message: string, level: string): string | undefined {
    if (!this.sampled()) return undefined;
    if (!LEVELS.includes(level)) {
      debug(`unknown level "${level}", using "info"`);
      level = "info";
    }
    const item = this.item(level);
    item.message = truncate(message, MAX_MESSAGE);
    if (message.length > MAX_MESSAGE) item._meta = { message: { truncated_from: message.length } };
    return this.send(item);
  }

  private sampled(): boolean {
    if (Math.random() < this.options.sampleRate) return true;
    debug("event dropped by sampleRate");
    return false;
  }

  private item(level: string): Item {
    return {
      type: "error",
      event_id: eventId(),
      timestamp: new Date().toISOString(),
      level,
      platform: this.platform.platform,
    };
  }

  private send(item: Item): string {
    this.transport.send({ ...this.head, items: [item] });
    return item.event_id as string;
  }
}

export function truncate(text: string, limit: number): string {
  if (text.length <= limit) return text;
  let end = limit - 1;
  if (/[\uD800-\uDBFF]/.test(text[end - 1] ?? "")) end--; // don't cut a character in two
  return `${text.slice(0, end)}…`;
}

function eventId(): string {
  const crypto = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (crypto?.randomUUID) return crypto.randomUUID().replace(/-/g, "");
  let id = ""; // Node 18 has no global crypto
  for (let i = 0; i < 32; i++) id += Math.floor(Math.random() * 16).toString(16);
  return id;
}
