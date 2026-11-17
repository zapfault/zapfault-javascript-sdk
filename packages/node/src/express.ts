// Express turns an error in a route into a 500 itself, so it never reaches
// Node's crash hooks. This error handler reports it and passes it on. The
// request's own scope already comes from the http integration.

import { captureUnhandled, debug, describe } from "@zapfault/core";
import { watchExpressRoutes } from "./request";

type Next = (error?: unknown) => void;
type ErrorHandler = (error: unknown, req: unknown, res: unknown, next: Next) => void;

/** An Express app or router: anything with use(). Express itself isn't a dependency. */
export interface ExpressApp {
  use(handler: ErrorHandler): unknown;
}

/**
 * Reports the errors Express answers with a 5xx, then passes them on to your
 * own error handlers. Call it after your routes and before your own error
 * handlers. A 4xx error, like a 404 from http-errors, is not reported.
 */
export function setupExpressErrorHandler(app: ExpressApp): void {
  try {
    watchExpressRoutes();
    app.use(function zapfaultErrorHandler(error: unknown, _req: unknown, _res: unknown, next: Next): void {
      if (serverError(error)) captureUnhandled(error, "express");
      next(error);
    });
  } catch (error) {
    debug(`setupExpressErrorHandler failed: ${describe(error)}`);
  }
}

function serverError(error: unknown): boolean {
  try {
    const { status, statusCode } = (error ?? {}) as { status?: unknown; statusCode?: unknown };
    const code = Number(status ?? statusCode);
    return !Number.isInteger(code) || code >= 500;
  } catch {
    return true;
  }
}
