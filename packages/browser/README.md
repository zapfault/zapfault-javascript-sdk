# @zapfault/browser

Error tracking for web pages. Sends events to [Zapfault](https://zapfault.com).
Browsers from the last three years (ES2020), no dependencies, under 10 KB.

```sh
npm install @zapfault/browser
```

For React use [`@zapfault/react`](../react), for Next.js
[`@zapfault/nextjs`](../nextjs); both include everything here.

## Usage

Call `init` once, before the rest of your page's code. The DSN is on your
project's setup page in Zapfault. It can ship in your bundle: it can only send
events, not read them.

```js
import * as zapfault from "@zapfault/browser";

zapfault.init({ dsn: "https://<public_key>@ingest.zapfault.com/<project_id>" });
```

From then on, an error nobody catches and a promise rejection nobody handles
are reported. The browser still shows them in the console. To report one you
caught, or a message:

```js
try {
  await saveDraft(draft);
} catch (error) {
  zapfault.captureException(error);
  showSaveFailed();
}

zapfault.captureMessage("Checkout took over 10 s", "warning");
```

`init` does nothing outside a browser, so code rendered on a server can import
the SDK and call it.

## What an error carries

- The page's URL (the query string with secret-looking values `[Filtered]`,
  no `#fragment`), the browser and its version, and the operating system.
- Breadcrumbs of what happened before it, the last 100: each click (as a CSS
  selector of the element, like `form#checkout > button.primary`), each change
  of page within the app (`pushState`, `replaceState`, back and forward) and
  `console.log`, `info`, `warn` and `error` lines.
- What you set with `setUser`, `setTag`, `setTags`, `setContext` and
  `addBreadcrumb`, as in [`@zapfault/node`](../node#who-where-and-what-happened-before).
  A page has one user, so this data is the page's; `withScope(callback)` keeps
  what it sets to the errors captured while `callback` runs, until its first
  `await`.
- The stack trace from Chrome, Edge, Firefox and Safari. Frames from
  `node_modules` (as a dev server serves them), extensions and the browser's
  own code are marked as library code; with no source maps yet, a bundled
  library counts as your code.

These are not reported: ResizeObserver loop warnings, errors from browser
extensions, and `Script error.`, which is all a browser tells about an error
in a script from another origin. To get those errors, add
`crossorigin="anonymous"` to that script's tag (with `debug: true` the SDK
says so).

## Sending

Events go out in the background with `fetch`, as a plain request that needs
no CORS check first, and without cookies. When the page is hidden (a tab
switched or closed, a phone's screen locked) what is queued is sent at once,
and it still arrives after the page is gone. A failed send is tried again and
a 429 or 503 pauses sending, as in Node.

## Options

The options of [`@zapfault/node`](../node#options), passed to `init` only (a
page has no environment variables). The differences:

| Option | In the browser |
|---|---|
| `release` | none unless you set it, for example from your build: `release: import.meta.env.VITE_COMMIT` |
| `environment` | `"production"` unless you set it |
| `disabledIntegrations` | `["clicks"]` or `["navigation"]` stop those breadcrumbs |
| `shutdownTimeout`, `transport` | as in Node; there is no process exit to wait for |

## Functions

As in [`@zapfault/node`](../node#functions): `init`, `captureException`,
`captureMessage`, `setUser`, `setTag`, `setTags`, `setContext`,
`addBreadcrumb`, `withScope`, `flush`, `close`, `isEnabled`, and
`captureUnhandled` for framework packages.
