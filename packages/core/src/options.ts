// The settings init resolves: an argument wins, then a ZAPFAULT_* environment
// variable, then the default.

import { warnOnce } from "./debug";
import type { Event, Hint } from "./protocol";

/** Integration is the SDK's integration names, so a misspelled one is a compile error. */
export interface Options<Integration extends string = string> {
  /** Where to send events; without one the SDK is off. Default in Node: ZAPFAULT_DSN. */
  dsn?: string;
  /** false turns the SDK off. */
  enabled?: boolean;
  /** Prints what the SDK does. */
  debug?: boolean;
  /** Default in Node: APP_ENV, ENVIRONMENT or NODE_ENV; then "production". */
  environment?: string;
  /** The app's version. Default in Node: the commit your host sets, then `git rev-parse HEAD`. */
  release?: string;
  /** The name of this app or service. */
  service?: string;
  /** The share of events sent, 0 to 1. */
  sampleRate?: number;
  /** "console" prints events instead of sending them. */
  transport?: "http" | "console";
  /** Events waiting to be sent; more are dropped. Default 100. */
  maxQueueSize?: number;
  /** Milliseconds to keep sending when a Node process ends. Default 2000. */
  shutdownTimeout?: number;
  /**
   * Called with each event before it is sent: return it (changed or not) to
   * send it, or null to drop it. If it throws, the event is dropped.
   * `hint.originalException` is the error itself, to tell errors apart by class.
   */
  beforeSend?: (event: Event, hint: Hint) => Event | null;
  /** Breadcrumbs kept, 0 to 100. Default 100. */
  maxBreadcrumbs?: number;
  /** console.log, info, warn and error become breadcrumbs. Default true. */
  consoleBreadcrumbs?: boolean;
  /** Integrations to turn off, by name. */
  disabledIntegrations?: Integration[];
}

type Optional = "dsn" | "release" | "service" | "beforeSend";
export type Resolved = Required<Omit<Options, Optional>> & Pick<Options, Optional>;

export type Env = (name: string) => string | undefined;

// Hosting platforms that set the deployed commit for us.
const RELEASE_VARS = [
  "GITHUB_SHA",
  "VERCEL_GIT_COMMIT_SHA",
  "RENDER_GIT_COMMIT",
  "HEROKU_SLUG_COMMIT",
  "RAILWAY_GIT_COMMIT_SHA",
  "CF_PAGES_COMMIT_SHA",
];

export function resolveOptions(input: Options, env: Env): Resolved {
  const args: Record<string, unknown> = { ...input };
  function get<T>(name: string, convert: (value: unknown) => T, fallback: T, fromEnv = true): T {
    let value = args[name];
    delete args[name];
    if (value == null && fromEnv)
      value = env(`ZAPFAULT_${name.replace(/[A-Z]/g, "_$&").toUpperCase()}`) || undefined;
    if (value == null) return fallback;
    try {
      return convert(value);
    } catch {
      warnOnce(`invalid ${name} ${show(value)}, using ${show(fallback)}`);
      return fallback;
    }
  }
  const first = (...names: string[]) => names.map(env).find(Boolean);
  const resolved: Resolved = {
    dsn: get("dsn", text, undefined),
    enabled: get("enabled", bool, true),
    debug: get("debug", bool, false),
    environment:
      get("environment", text, undefined) || first("APP_ENV", "ENVIRONMENT", "NODE_ENV") || "production",
    release: get("release", text, undefined) || first(...RELEASE_VARS),
    service: get("service", text, undefined),
    sampleRate: get("sampleRate", rate, 1),
    transport: get("transport", transport, "http"),
    maxQueueSize: get("maxQueueSize", count, 100, false),
    shutdownTimeout: get("shutdownTimeout", milliseconds, 2000, false),
    beforeSend: get("beforeSend", fn, undefined, false),
    maxBreadcrumbs: get("maxBreadcrumbs", breadcrumbs, 100, false),
    consoleBreadcrumbs: get("consoleBreadcrumbs", bool, true, false),
    disabledIntegrations: get("disabledIntegrations", names, [], false),
  };
  for (const name of Object.keys(args)) warnOnce(`unknown option "${name}" ignored`);
  return resolved;
}

function show(value: unknown): string {
  try {
    return typeof value === "function" ? "function" : String(JSON.stringify(value));
  } catch {
    return String(value);
  }
}

function text(value: unknown): string {
  if (typeof value !== "string") throw new TypeError();
  return value;
}

function bool(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  const word = String(value).trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(word)) return true;
  if (["0", "false", "no", "off"].includes(word)) return false;
  throw new TypeError();
}

function number(value: unknown): number {
  const n = typeof value === "string" ? Number(value.trim()) : value;
  if (typeof n !== "number" || Number.isNaN(n)) throw new TypeError();
  return n;
}

function rate(value: unknown): number {
  const n = number(value);
  if (n < 0 || n > 1) throw new RangeError();
  return n;
}

function count(value: unknown): number {
  const n = number(value);
  if (!Number.isInteger(n) || n < 1) throw new RangeError();
  return n;
}

function breadcrumbs(value: unknown): number {
  const n = number(value);
  if (!Number.isInteger(n) || n < 0 || n > 100) throw new RangeError();
  return n;
}

function names(value: unknown): string[] {
  const list = typeof value === "string" ? [value] : value;
  if (!Array.isArray(list)) throw new TypeError();
  return list.map(String);
}

function milliseconds(value: unknown): number {
  const n = number(value);
  if (!Number.isFinite(n) || n < 0) throw new RangeError();
  return n;
}

function fn(value: unknown): Resolved["beforeSend"] {
  if (typeof value !== "function") throw new TypeError();
  return value as Resolved["beforeSend"];
}

function transport(value: unknown): "http" | "console" {
  if (value !== "http" && value !== "console") throw new TypeError();
  return value;
}
