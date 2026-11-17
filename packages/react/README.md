# @zapfault/react

Error tracking for React apps. Sends events to [Zapfault](https://zapfault.com).
React 18+. Includes everything [`@zapfault/browser`](../browser) has, so it is
the only package you install.

```sh
npm install @zapfault/react
```

## Usage

Call `init` before rendering, and wrap your app in `ErrorBoundary`:

```jsx
import { createRoot } from "react-dom/client";
import * as zapfault from "@zapfault/react";
import App from "./App";

zapfault.init({ dsn: "https://<public_key>@ingest.zapfault.com/<project_id>" });

createRoot(document.getElementById("root")).render(
  <zapfault.ErrorBoundary fallback={<p>Something went wrong.</p>}>
    <App />
  </zapfault.ErrorBoundary>,
);
```

An error thrown while rendering a component inside it is reported with the
component stack (which components it happened in), and `fallback` shows
instead of the children. Errors in event handlers and timers are not rendering
errors: they reach the page and are reported as in `@zapfault/browser`.

## ErrorBoundary

| Prop | |
|---|---|
| `fallback` | What shows after an error: an element, or a function `({ error, resetError }) => element`; `resetError()` renders the children again. Without it, nothing shows. |
| `onError` | Called with `(error, componentStack, eventId)` once the error is reported. |

With a `fallback` the error counts as handled (your app showed something),
without one as unhandled. Boundaries can be nested; an error is reported by
the nearest one, once.

## React 19's root error options

React 19 can tell you about every error it handles, also outside your
boundaries. To report those with their component stack:

```jsx
createRoot(document.getElementById("root"), {
  onUncaughtError: zapfault.reactErrorHandler(),
  onCaughtError: zapfault.reactErrorHandler(),
}).render(<App />);
```

`reactErrorHandler(callback?)` calls `callback(error, errorInfo)` after
reporting. Use either this or `ErrorBoundary` for an error, not both on the
same tree: an error is sent once anyway, so the second has nothing to add.

Everything else (options, functions, what an error carries) is as in
[`@zapfault/browser`](../browser).
