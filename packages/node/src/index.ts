// Zapfault error tracking for Node.js. Call init({ dsn }) once when the app starts.

import { AsyncLocalStorage } from "node:async_hooks";
import { execFileSync } from "node:child_process";
import os from "node:os";
import {
  close,
  debug,
  describe,
  getClient,
  type Options,
  type Platform,
  type Scope,
  start,
} from "@zapfault/core";
import { version } from "../package.json";
import { frame } from "./frames";
import { installHooks } from "./hooks";
import { patchConsole, patchServers } from "./patches";
import { connect } from "./transport";

export type { Breadcrumb, BreadcrumbType, Event, Hint, Level, Options, User } from "@zapfault/core";
export {
  addBreadcrumb,
  captureException,
  captureMessage,
  close,
  flush,
  isEnabled,
  setContext,
  setTag,
  setTags,
  setUser,
  withScope,
} from "@zapfault/core";

const scopes = new AsyncLocalStorage<Scope>();

const node: Platform = {
  platform: "node",
  sdk: { name: "zapfault.node", version },
  env: (name) => process.env[name],
  resource: (options) => ({
    service: options.service,
    release: options.release || gitRelease(),
    environment: options.environment,
    host: os.hostname(),
    runtime: { name: "node", version: process.versions.node },
    os: { name: os.type() === "Windows_NT" ? "Windows" : os.type(), version: os.release() },
  }),
  frame,
  scopes: { get: () => scopes.getStore(), run: (scope, callback) => scopes.run(scope, callback) },
  connect,
};

let installed = false;
let exiting = false;

/**
 * Turns the SDK on: errors nobody catches are reported from then on. Calling
 * it again replaces the earlier setup.
 */
export function init(options: Options = {}): void {
  try {
    if (start(options, node) && !installed) {
      installed = true;
      process.on("beforeExit", beforeExit);
      installHooks();
      patchServers();
      patchConsole();
    }
  } catch (error) {
    debug(`init failed: ${describe(error)}`);
  }
}

// The SDK keeps nothing open that holds the process, so when the app's own
// work is done Node emits beforeExit: whatever is still queued gets up to
// shutdownTimeout to go out, and then the process ends as it would have.
function beforeExit(): void {
  const client = getClient();
  if (!client || exiting) return;
  exiting = true;
  void client.transport.flush(client.options.shutdownTimeout, true).then(async (sent) => {
    if (!sent) {
      debug("exiting before every event was sent (shutdownTimeout)");
      await close(0);
    }
    exiting = false;
  });
}

/** The commit checked out where the app runs, for apps deployed from git. */
function gitRelease(): string | undefined {
  try {
    const sha = execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
      timeout: 1000,
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    });
    return sha.trim() || undefined;
  } catch {
    return undefined;
  }
}
