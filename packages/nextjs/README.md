# @zapfault/nextjs

Error tracking for Next.js apps, on the server and in the browser. Sends events
to [Zapfault](https://zapfault.com). Next.js 15.3+ with the App Router.
Includes [`@zapfault/node`](../node) for the server and
[`@zapfault/react`](../react) for the browser.

```sh
npm install @zapfault/nextjs
```

## Usage

Three files. `instrumentation.ts`, next to `app/` (or in `src/`), for the
server:

```ts
import * as zapfault from "@zapfault/nextjs";

export function register() {
  zapfault.init(); // reads ZAPFAULT_DSN
}

export const onRequestError = zapfault.captureRequestError;
```

`instrumentation-client.ts`, in the same place, for the browser. Next puts
only `NEXT_PUBLIC_` variables in the browser's code:

```ts
import * as zapfault from "@zapfault/nextjs/client";

zapfault.init({ dsn: process.env.NEXT_PUBLIC_ZAPFAULT_DSN });
```

And `app/error.tsx`, as Next's error page for a client component's error:

```tsx
"use client";
import { useEffect } from "react";
import * as zapfault from "@zapfault/nextjs/client";

export default function Error({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    if (!error.digest) zapfault.captureException(error); // with a digest, the server reported it
  }, [error]);
  return <p>Something went wrong.</p>;
}
```

`.env.local` (or your host's settings):

```sh
ZAPFAULT_DSN="https://<public_key>@ingest.zapfault.com/<project_id>"
NEXT_PUBLIC_ZAPFAULT_DSN="https://<public_key>@ingest.zapfault.com/<project_id>"
```

## What is reported

- On the server: an error in a server component, a route handler, a server
  action or a proxy on the Node runtime (Next 16's `proxy.ts`), as unhandled,
  with the route as written (`GET /orders/[id]`), the request as in
  [Express](../node#express) (secrets left out or `[Filtered]`), and whether
  it came from rendering, a route or an action. `notFound()`, `redirect()` and Next's other control-flow errors are
  not reported. What you set with `setUser` and `setTag` while handling a
  request is only on that request's errors, as in `@zapfault/node`.
- In the browser: everything `@zapfault/react` reports, with clicks, page
  changes and console lines before it.

The edge runtime has no Node APIs, so there the SDK does nothing yet: route
handlers on `runtime = "edge"` and Next 15's middleware are not reported. The import
still works there, so `instrumentation.ts` needs no runtime check.

`captureRequestError(error, request, context)` is Next's `onRequestError`
hook; the rest of the functions and options are those of
[`@zapfault/node`](../node) on the server and
[`@zapfault/browser`](../browser) in the browser.
