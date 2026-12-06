// The public functions. Each one catches everything, because the SDK must
// never break the app it watches. While the SDK is off there is no client and
// every function does nothing.

import { Client, type Platform } from "./client";
import { debug, describe, setDebug, warnOnce } from "./debug";
import { type Dsn, parseDsn } from "./dsn";
import { MAX_FRAMES } from "./event";
import { type Options, type Resolved, resolveOptions } from "./options";
import type { Breadcrumb, Event, Level, User } from "./protocol";
import { currentScope, fork, resetScopes, type Scope } from "./scope";
import { state } from "./state";

/** The platform's init calls this; calling it again replaces the earlier setup. */
export function start(options: Options, platform: Platform): Client | undefined {
  const old = state.client;
  state.client = undefined;
  if (old) void old.transport.close(old.options.shutdownTimeout);
  // V8 records only 10 frames per error by default. Record more than the
  // 100 sent, so a deeper stack is cut with the count of what was left out.
  // Engines without the setting (Firefox, Safari) are left alone.
  const v8 = Error as { stackTraceLimit?: number };
  if (typeof v8.stackTraceLimit === "number" && v8.stackTraceLimit < MAX_FRAMES * 2) {
    v8.stackTraceLimit = MAX_FRAMES * 2;
  }
  const resolved = resolveOptions(options, platform.env);
  resetScopes(resolved.maxBreadcrumbs, platform.scopes);
  state.client = create(resolved, platform);
  return state.client;
}

export function getClient(): Client | undefined {
  return state.client;
}

/** Sends a message as an event. Returns its event ID, or undefined when the SDK is off. */
export function captureMessage(message: string, level: Level = "info"): string | undefined {
  try {
    return state.client?.captureMessage(String(message), level);
  } catch (error) {
    debug(`captureMessage failed: ${describe(error)}`);
    return undefined;
  }
}

/**
 * Sends an error you caught as an event, marked handled. Anything thrown works,
 * not only Error objects. The same error is sent once, so capturing it and then
 * throwing it on does not report it twice. Returns its event ID, or undefined
 * when the SDK is off.
 */
export function captureException(error: unknown): string | undefined {
  return captureUnhandled(error, "manual", true);
}

/**
 * For the SDK's hooks and Zapfault's framework packages (React, Next.js), not
 * for apps: an error the framework caught, with how (mechanism); fill adds
 * what the framework knows, like the route.
 */
export function captureUnhandled(
  error: unknown,
  mechanism: string,
  handled = false,
  fill?: (event: Event) => void,
): string | undefined {
  try {
    return state.client?.captureException(error, mechanism, handled, fill);
  } catch (e) {
    debug(`captureException failed: ${describe(e)}`);
    return undefined;
  }
}

/** Who was affected: id, email, username, ip_address and attributes. null clears it. */
export function setUser(user: User | null): void {
  onScope((scope) => scope.setUser(user));
}

/** A searchable key and value, like ("plan", "pro"); null removes the tag. */
export function setTag(key: string, value: string | number | boolean | null): void {
  onScope((scope) => scope.setTag(key, value));
}

export function setTags(tags: Record<string, string | number | boolean | null>): void {
  onScope((scope) => {
    for (const [key, value] of Object.entries(tags)) scope.setTag(key, value);
  });
}

/** Structured data shown on the event, not searchable, like ("cart", { items: 3 }); null removes it. */
export function setContext(name: string, context: Record<string, unknown> | null): void {
  onScope((scope) => scope.setContext(name, context));
}

/** Something that happened; the latest ones are sent with the next error. */
export function addBreadcrumb(breadcrumb: Breadcrumb): void {
  onScope((scope) => scope.addBreadcrumb(breadcrumb));
}

/**
 * Runs callback, and what it sets (user, tags, breadcrumbs) stays inside it,
 * across every await. Returns what callback returns.
 */
export function withScope<T>(callback: () => T): T {
  return state.client ? fork(callback) : callback();
}

/** For the platform: runs one incoming request in its own scope; fill adds the request to an event. */
export function requestScope<T>(callback: () => T, fill: (event: Event) => void): T {
  return state.client && !state.client.options.disabledIntegrations.includes("http")
    ? fork(callback, fill)
    : callback();
}

/** For the platform: fills every event in, like the browser's page URL. */
export function addProcessor(processor: (event: Event) => void): void {
  onScope((scope) => scope.processors.push(processor));
}

function onScope(change: (scope: Scope) => void): void {
  if (!state.client) return;
  try {
    change(currentScope());
  } catch (error) {
    debug(`setting scope data failed: ${describe(error)}`);
  }
}

/** Waits until everything captured so far is sent, at most timeout ms. Resolves false if time ran out. */
export async function flush(timeout = 2000): Promise<boolean> {
  try {
    return state.client ? await state.client.transport.flush(timeout) : true;
  } catch (error) {
    debug(`flush failed: ${describe(error)}`);
    return false;
  }
}

/** Flushes, then turns the SDK off. */
export async function close(timeout = 2000): Promise<boolean> {
  const closing = state.client;
  state.client = undefined;
  try {
    return closing ? await closing.transport.close(timeout) : true;
  } catch (error) {
    debug(`close failed: ${describe(error)}`);
    return false;
  }
}

export function isEnabled(): boolean {
  return state.client !== undefined;
}

function create(options: Resolved, platform: Platform): Client | undefined {
  setDebug(options.debug);
  if (!options.enabled) {
    debug("enabled: false, the SDK is off");
    return undefined;
  }
  let dsn: Dsn | undefined;
  if (options.dsn) {
    try {
      dsn = parseDsn(options.dsn);
    } catch (error) {
      warnOnce(`the DSN is invalid, the SDK is off: ${(error as Error).message}`);
      return undefined;
    }
  } else if (options.transport !== "console") {
    debug("no DSN, the SDK is off");
    return undefined;
  }
  const created = new Client(options, dsn, platform);
  debug(`on, transport=${options.transport}, environment=${options.environment}`);
  return created;
}
