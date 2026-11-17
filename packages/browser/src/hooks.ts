// Errors nobody caught on the page. The SDK only listens, so the browser
// still shows them in the console as before. When the page is hidden (a tab
// switched or closed, a phone's screen locked), what is queued is sent at
// once, as it may never be shown again.

import { captureUnhandled, debug, getClient, parseStack } from "@zapfault/core";
import { EXTENSION } from "./frames";

// Not bugs: a browser warning reported as an error.
const NOISE = /ResizeObserver loop (limit exceeded|completed with undelivered notifications)/;

export function installHooks(): void {
  window.addEventListener("error", (event) => {
    if (!(event instanceof ErrorEvent) || NOISE.test(event.message)) return;
    if (event.error == null && /^(Uncaught )?Script error\.?$/.test(event.message)) {
      debug(
        '"Script error." from another origin\'s script, dropped: add crossorigin="anonymous" to its <script> tag',
      );
      return;
    }
    const error = event.error ?? event.message;
    if (!fromExtension(error)) captureUnhandled(error, "onerror");
  });
  window.addEventListener("unhandledrejection", (event) => {
    if (!fromExtension(event.reason)) captureUnhandled(event.reason, "onunhandledrejection");
  });
  const hidden = () => getClient()?.transport.sendQueued();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") hidden();
  });
  window.addEventListener("pagehide", hidden);
}

// A browser extension's error on the page: not the app's.
function fromExtension(error: unknown): boolean {
  try {
    const stack = (error as { stack?: unknown } | null)?.stack;
    const lines = typeof stack === "string" ? parseStack(stack) : [];
    return lines.length > 0 && lines.every((line) => EXTENSION.test(line.file));
  } catch {
    return false;
  }
}
