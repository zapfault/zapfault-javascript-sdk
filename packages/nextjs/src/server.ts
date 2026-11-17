// Zapfault for Next.js, on the server: everything @zapfault/node has, plus
// captureRequestError for Next's onRequestError hook. In instrumentation.ts:
//
//   import * as zapfault from "@zapfault/nextjs";
//   export function register() { zapfault.init(); }
//   export const onRequestError = zapfault.captureRequestError;

import { captureUnhandled } from "@zapfault/node";

export * from "@zapfault/node";

/** What Next.js passes to onRequestError, as far as the SDK reads it. */
export interface RequestErrorInfo {
  path: string;
  method: string;
  headers?: Record<string, string | string[] | undefined>;
}

export interface RequestErrorContext {
  routerKind: string; // "App Router" | "Pages Router"
  routePath: string; // as written: "/orders/[id]"
  routeType: string; // "render" | "route" | "action" | "proxy" | "middleware"
  renderSource?: string;
  revalidateReason?: string;
}

// redirect(), notFound() and dynamic rendering throw these on purpose.
const CONTROL_FLOW = /^(NEXT_|DYNAMIC_SERVER_USAGE$|BAILOUT_TO_CLIENT_SIDE_RENDERING$)/;

/**
 * Reports an error Next.js caught while handling a request: in a server
 * component, a route handler, a server action or the proxy (middleware).
 * Next answers with its error page either way, so these never crash the
 * process and need this hook.
 */
export function captureRequestError(
  error: unknown,
  request: RequestErrorInfo,
  context: RequestErrorContext,
): void {
  try {
    const digest = (error as { digest?: unknown } | null)?.digest;
    if (typeof digest === "string" && CONTROL_FLOW.test(digest)) return;
    captureUnhandled(error, "nextjs", false, (event) => {
      event.route = `${request.method} ${context.routePath}`;
      event.contexts = {
        ...event.contexts,
        nextjs: {
          routerKind: context.routerKind,
          routeType: context.routeType,
          renderSource: context.renderSource,
        },
      };
      // The http integration fills in the request, filtered; without it, only the path.
      if (!event.request) event.request = { method: request.method, url: request.path.split("?")[0] };
    });
  } catch {
    // never break Next's error handling
  }
}
