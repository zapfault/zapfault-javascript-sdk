// The public functions. Each one catches everything, because the SDK must
// never break the app it watches. While the SDK is off there is no client and
// every function does nothing.

import { Client, type Platform } from "./client";
import { debug, describe, setDebug, warnOnce } from "./debug";
import { type Dsn, parseDsn } from "./dsn";
import { type Options, type Resolved, resolveOptions } from "./options";
import type { Level } from "./protocol";

let client: Client | undefined;

/** The platform's init calls this; calling it again replaces the earlier setup. */
export function start(options: Options, platform: Platform): Client | undefined {
  const old = client;
  client = undefined;
  if (old) void old.transport.close(old.options.shutdownTimeout);
  client = create(resolveOptions(options, platform.env), platform);
  return client;
}

export function getClient(): Client | undefined {
  return client;
}

/** Sends a message as an event. Returns its event ID, or undefined when the SDK is off. */
export function captureMessage(message: string, level: Level = "info"): string | undefined {
  try {
    return client?.captureMessage(String(message), level);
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

/** For the platform's hooks: an error nobody caught, with how it was caught. */
export function captureUnhandled(error: unknown, mechanism: string, handled = false): string | undefined {
  try {
    return client?.captureException(error, mechanism, handled);
  } catch (e) {
    debug(`captureException failed: ${describe(e)}`);
    return undefined;
  }
}

/** Waits until everything captured so far is sent, at most timeout ms. Resolves false if time ran out. */
export async function flush(timeout = 2000): Promise<boolean> {
  try {
    return client ? await client.transport.flush(timeout) : true;
  } catch (error) {
    debug(`flush failed: ${describe(error)}`);
    return false;
  }
}

/** Flushes, then turns the SDK off. */
export async function close(timeout = 2000): Promise<boolean> {
  const closing = client;
  client = undefined;
  try {
    return closing ? await closing.transport.close(timeout) : true;
  } catch (error) {
    debug(`close failed: ${describe(error)}`);
    return false;
  }
}

export function isEnabled(): boolean {
  return client !== undefined;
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
