// What the app tells the SDK about the moment an error happens: the user, the
// tags, structured contexts, and the breadcrumbs that led up to it.
//
// One scope is active at a time in each async context (the platform's
// storage; AsyncLocalStorage in Node); until something opens another, that is
// the process-wide scope. withScope works on a copy of the active one, so
// nothing set inside it leaks out, and the Node SDK opens such a copy for
// every incoming request, which keeps requests apart.

import { debug, describe } from "./debug";
import { MAX_VALUE, truncate } from "./event";
import type { Breadcrumb, BreadcrumbType, Event, Level, User } from "./protocol";
import { state } from "./state";

const MAX_TAGS = 50;
const MAX_TAG_VALUE = 200;
const MAX_DEPTH = 10;
const MAX_ITEMS = 100;
const TAG_KEY = /^[a-zA-Z0-9_.:-]{1,32}$/;
const USER_FIELDS = ["id", "email", "username", "ip_address"];
export const LEVELS: readonly string[] = ["fatal", "error", "warning", "info", "debug"] satisfies Level[];
const TYPES: readonly string[] = [
  "default",
  "http",
  "navigation",
  "ui",
  "query",
  "log",
] satisfies BreadcrumbType[];

type Crumb = NonNullable<Event["breadcrumbs"]>[number];

/** Where the active scope is kept: AsyncLocalStorage in Node. */
export interface ScopeStorage {
  get(): Scope | undefined;
  run<T>(scope: Scope, callback: () => T): T;
}

export class Scope {
  user: Event["user"];
  tags: Record<string, string> = {};
  contexts: Record<string, unknown> = {};
  breadcrumbs: Crumb[] = [];
  inRequest = false; // the scope opened for an incoming request
  // Functions that fill an event in when it is sent: the request is read this
  // way, so requests without errors read nothing.
  processors: Array<(event: Event) => void> = [];

  constructor(readonly maxBreadcrumbs = 100) {}

  copy(breadcrumbs: boolean): Scope {
    const scope = new Scope(this.maxBreadcrumbs);
    scope.user = this.user;
    scope.tags = { ...this.tags };
    scope.contexts = { ...this.contexts };
    if (breadcrumbs) scope.breadcrumbs = [...this.breadcrumbs];
    scope.inRequest = this.inRequest;
    scope.processors = [...this.processors];
    return scope;
  }

  setUser(user: User | null): void {
    if (user == null) {
      this.user = undefined;
      return;
    }
    if (typeof user !== "object") {
      debug(`setUser: expected an object or null, got ${typeof user}`);
      return;
    }
    const out: NonNullable<Event["user"]> = {};
    const attributes: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(user)) {
      if (value == null) continue;
      if (USER_FIELDS.includes(key)) out[key as "id"] = truncate(String(value), MAX_TAG_VALUE);
      else if (key === "attributes" && typeof value === "object") Object.assign(attributes, value);
      else attributes[key] = value; // from JavaScript, which the types don't check
    }
    if (Object.keys(attributes).length) out.attributes = jsonSafe(attributes) as Record<string, unknown>;
    this.user = out;
  }

  setTag(key: string, value: unknown): void {
    key = String(key);
    if (value == null) {
      delete this.tags[key];
      return;
    }
    if (!TAG_KEY.test(key)) {
      debug(`tag "${key}" dropped: keys are 1 to 32 letters, digits, _ . : or -`);
      return;
    }
    if (!(key in this.tags) && Object.keys(this.tags).length >= MAX_TAGS) {
      debug(`tag "${key}" dropped: at most ${MAX_TAGS} tags`);
      return;
    }
    this.tags[key] = truncate(String(value), MAX_TAG_VALUE);
  }

  setContext(name: string, value: Record<string, unknown> | null): void {
    if (value == null) delete this.contexts[String(name)];
    else this.contexts[String(name)] = jsonSafe(value);
  }

  addBreadcrumb(crumb: Breadcrumb): void {
    if (this.maxBreadcrumbs === 0) return;
    const { message, category, level, type, data } = crumb ?? {};
    const out: Crumb = {
      timestamp: new Date().toISOString(),
      type: type && TYPES.includes(type) ? type : "default",
      level: level && LEVELS.includes(level) ? level : "info",
    };
    if (message != null) out.message = truncate(String(message), MAX_VALUE);
    if (category != null) out.category = truncate(String(category), MAX_TAG_VALUE);
    if (data && typeof data === "object") out.data = jsonSafe(data) as Record<string, unknown>;
    this.breadcrumbs.push(out);
    if (this.breadcrumbs.length > this.maxBreadcrumbs) this.breadcrumbs.shift();
  }

  /** Copies the scope's data into an event. */
  apply(event: Event): void {
    if (this.user) event.user = { ...this.user };
    if (Object.keys(this.tags).length) event.tags = { ...this.tags };
    if (Object.keys(this.contexts).length) event.contexts = { ...this.contexts };
    if (this.breadcrumbs.length) event.breadcrumbs = [...this.breadcrumbs];
    for (const processor of this.processors) {
      try {
        processor(event);
      } catch (error) {
        debug(`filling in the event failed: ${describe(error)}`);
      }
    }
  }
}

/** init starts the process-wide scope over. */
export function resetScopes(maxBreadcrumbs: number, store: ScopeStorage): void {
  state.global = new Scope(maxBreadcrumbs);
  state.storage = store;
}

export function currentScope(): Scope {
  const active = state.storage?.get();
  if (active) return active;
  if (!state.global) state.global = new Scope();
  return state.global;
}

/** The scope an error was thrown in, if it left a withScope block or a request. */
export function scopeFor(error: unknown): Scope {
  return (typeof error === "object" && error !== null && state.errorScopes.get(error)) || currentScope();
}

/**
 * Runs callback with a copy of the active scope. An error leaving it keeps the
 * copy, so it is reported with the block's data even when it is only caught
 * (or not) after the block ends. A request starts without the breadcrumbs
 * logged outside it, such as other requests' console lines.
 */
export function fork<T>(callback: () => T, request?: (event: Event) => void): T {
  const { storage } = state;
  const active = storage?.get();
  if (!storage || (request && active?.inRequest)) return callback(); // a request in a request keeps its own
  const scope = (active ?? currentScope()).copy(!request);
  if (request) {
    scope.inRequest = true;
    scope.processors.push(request);
  }
  let result: T;
  try {
    result = storage.run(scope, callback);
  } catch (error) {
    remember(error, scope);
    throw error;
  }
  if (result instanceof Promise) {
    return result.catch((error: unknown) => {
      remember(error, scope);
      throw error;
    }) as T;
  }
  return result;
}

function remember(error: unknown, scope: Scope): void {
  if (typeof error === "object" && error !== null && !state.errorScopes.has(error))
    state.errorScopes.set(error, scope);
}

/** Data JSON can always hold: deep or long structures are cut, other values become text. */
export function jsonSafe(value: unknown, depth = 0, seen = new Set<object>()): unknown {
  if (value == null || typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : String(value);
  if (typeof value === "string") return truncate(value, MAX_VALUE);
  if (typeof value !== "object") return truncate(String(value), 256); // bigint, symbol, function
  if (depth >= MAX_DEPTH) return "[depth exceeded]";
  if (seen.has(value)) return "[circular]";
  seen.add(value);
  try {
    if (value instanceof Date) return value.toISOString();
    if (Array.isArray(value)) return value.slice(0, MAX_ITEMS).map((v) => jsonSafe(v, depth + 1, seen));
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value).slice(0, MAX_ITEMS)) {
      out[key] = jsonSafe((value as Record<string, unknown>)[key], depth + 1, seen);
    }
    return out;
  } catch {
    return "[unreadable]";
  } finally {
    seen.delete(value);
  }
}
