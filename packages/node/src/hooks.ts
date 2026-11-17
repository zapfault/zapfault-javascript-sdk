// Errors nobody caught. Node's own behavior stays as it is: the SDK only
// watches (uncaughtExceptionMonitor), so Node still prints the error and exits
// with code 1, and no more of the app's code runs. Just before that, what is
// still to be sent goes out, waiting at most shutdownTimeout.

import { captureUnhandled, getClient } from "@zapfault/core";

let installed = false;

export function installHooks(): void {
  if (installed) return;
  installed = true;
  process.on("uncaughtExceptionMonitor", (error, origin) => {
    if (origin === "unhandledRejection") captureUnhandled(unwrap(error), "unhandled_rejection");
    else captureUnhandled(error, "uncaught_exception");
    if (process.listenerCount("uncaughtException") === 0) drain(); // else the app handles it and goes on
  });
  // process.exit() ends the process without waiting for anything.
  process.on("exit", drain);
  // By default Node turns an unhandled rejection into an uncaught exception,
  // which the monitor sees. A listener here would stop that crash, so there is
  // one only when Node is told not to crash.
  const mode = rejectionMode();
  if (mode === "warn" || mode === "none" || mode === "warn-with-error-code") {
    process.on("unhandledRejection", (reason) => {
      captureUnhandled(reason, "unhandled_rejection");
      if (mode === "warn-with-error-code") process.exitCode = 1;
    });
  }
}

function drain(): void {
  const client = getClient();
  try {
    client?.transport.drain(client.options.shutdownTimeout);
  } catch {
    // the process is ending either way
  }
}

// A rejection with something other than an Error reaches the monitor wrapped
// by Node, its reason only in the message: report the reason, as without the wrapper.
const WRAPPED = /The promise rejected with the reason "([\s\S]*)"\.$/;

function unwrap(error: unknown): unknown {
  try {
    if ((error as { code?: unknown }).code !== "ERR_UNHANDLED_REJECTION") return error;
    return WRAPPED.exec((error as Error).message)?.[1] ?? error;
  } catch {
    return error;
  }
}

function rejectionMode(): string | undefined {
  const flags = [...process.execArgv, process.env.NODE_OPTIONS ?? ""].join(" ");
  return [...flags.matchAll(/--unhandled-rejections[= ](\S+)/g)].pop()?.[1];
}
