// Zapfault error tracking for the browser. Call init({ dsn }) once, as early
// as the page's own code starts.

import {
  addProcessor,
  type Options as CoreOptions,
  debug,
  describe,
  type Platform,
  patchConsole,
  type Scope,
  start,
} from "@zapfault/core";
import { version } from "../package.json";
import { patchClicks, patchHistory } from "./breadcrumbs";
import { frame } from "./frames";
import { installHooks } from "./hooks";
import { format, page, resource } from "./page";
import { connect } from "./transport";

export type { Breadcrumb, BreadcrumbType, Event, Hint, Level, Request, User } from "@zapfault/core";
export {
  addBreadcrumb,
  captureException,
  captureMessage,
  captureUnhandled,
  close,
  flush,
  isEnabled,
  setContext,
  setTag,
  setTags,
  setUser,
  withScope,
} from "@zapfault/core";

/** "clicks" and "navigation" record what was clicked and where the page went. */
export type Integration = "clicks" | "navigation";
export type Options = CoreOptions<Integration>;

// A page has no async context to follow: one scope is active at a time, and
// withScope's copy lasts until its callback returns, not across an await.
let active: Scope | undefined;

const browser: Platform = {
  platform: "browser",
  sdk: { name: "zapfault.browser", version },
  env: () => undefined,
  resource,
  frame,
  scopes: {
    get: () => active,
    run(scope, callback) {
      const previous = active;
      active = scope;
      try {
        return callback();
      } finally {
        active = previous;
      }
    },
  },
  connect,
};

let installed = false;

/**
 * Turns the SDK on: errors nobody catches are reported from then on. Calling
 * it again replaces the earlier setup. Outside a browser (server rendering)
 * it does nothing.
 */
export function init(options: Options = {}): void {
  try {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    if (!start(options, browser)) return;
    addProcessor(page);
    if (installed) return;
    installed = true;
    installHooks();
    patchConsole(format);
    patchClicks();
    patchHistory();
  } catch (error) {
    debug(`init failed: ${describe(error)}`);
  }
}
