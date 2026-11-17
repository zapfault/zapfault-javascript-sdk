// Wrapping the runtime's functions, the same way in Node and the browser: the
// original is always called with the same arguments, and what it returns or
// throws is passed on unchanged. Each wrapper checks at call time whether the
// SDK is on.

import { addBreadcrumb, getClient } from "./api";
import { debug, describe, isWriting } from "./debug";
import type { Level } from "./protocol";

const PATCHED = Symbol.for("zapfault.patched");

/** Whether fn is one of the SDK's wrappers, so nothing is wrapped twice. */
export function isPatched(fn: unknown): boolean {
  return typeof fn === "function" && PATCHED in fn;
}

export function mark(fn: object): void {
  Object.defineProperty(fn, PATCHED, { value: true });
}

const CONSOLE: Array<["log" | "info" | "warn" | "error", Level]> = [
  ["log", "info"],
  ["info", "info"],
  ["warn", "warning"],
  ["error", "error"],
];

/** console.log, info, warn and error become breadcrumbs; what they print is unchanged. */
export function patchConsole(format: (...args: unknown[]) => string): void {
  for (const [method, level] of CONSOLE) {
    const original = console[method] as (...args: unknown[]) => unknown;
    if (isPatched(original)) continue;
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
