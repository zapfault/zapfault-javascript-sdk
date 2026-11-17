# @zapfault/node

Error tracking for Node.js apps. Sends events to [Zapfault](https://zapfault.com).
Node 18.19+, no dependencies.

```sh
npm install @zapfault/node
```

## Usage

Call `init` once, as early as possible when your app starts. The DSN is on your
project's setup page in Zapfault.

```js
import * as zapfault from "@zapfault/node"; // or: const zapfault = require("@zapfault/node");

zapfault.init({ dsn: "https://<public_key>@ingest.zapfault.com/<project_id>" });
```

Without a `dsn`, the SDK reads `ZAPFAULT_DSN`. From then on, an error nobody
catches and a promise rejection nobody handles are reported. To report one you
caught, or a message:

```js
try {
  await chargeCard(order);
} catch (error) {
  zapfault.captureException(error);
  showPaymentFailed();
}

zapfault.captureMessage("Payment provider is slow", "warning");
```

## Errors nobody catches

Node's own behavior stays as it is. An uncaught error still prints the way
Node prints it and exits with code 1, and an unhandled rejection still crashes
the process (or only warns, with `--unhandled-rejections=warn`). Just before
the process exits, the error and anything else not yet sent go out, waiting at
most `shutdownTimeout`. If your app has its own `uncaughtException` listener,
the error is reported and your listener decides what happens next.

Each error comes with its `cause` chain, its stack trace, and the source lines
around each line of your code. Frames in `node_modules` and Node's own files
are marked as library code. Node keeps 10 frames per stack trace by default;
for more, set `Error.stackTraceLimit = 50` when your app starts.

An error is sent once: if you capture it and then throw it on, it is not
reported again.

Events are sent in the background, so capturing never waits on the network.
The first event opens a connection, and events that follow within 30 seconds
reuse it, so HTTPS sets up once rather than per event; after 30 quiet seconds
it is closed, and none is open again until the next event. The SDK never keeps
your process running: when your app's own work is done, or your code calls
`process.exit()`, whatever is still queued gets up to `shutdownTimeout` to go
out, and then the process ends as before.

If the server can't be reached or answers with a 5xx, an event is tried again
after 1 and then 2 seconds; when the process is ending it isn't tried again.
If the server answers 429 or 503, nothing is sent for the time it asks.

The SDK never throws and never stops your app. With no DSN or `enabled: false`
it does nothing, and with an invalid DSN it prints one warning and does
nothing.

## Options

Each option can be passed to `init` or set in the environment. An argument wins
over the environment variable.

| Option | Environment variable | Default |
|---|---|---|
| `dsn` | `ZAPFAULT_DSN` | none: the SDK is off |
| `enabled` | `ZAPFAULT_ENABLED` | `true` |
| `environment` | `ZAPFAULT_ENVIRONMENT`, then `APP_ENV`, `ENVIRONMENT`, `NODE_ENV` | `"production"` |
| `release` | `ZAPFAULT_RELEASE`, then your host's commit variable (`GITHUB_SHA`, `VERCEL_GIT_COMMIT_SHA`, …), then `git rev-parse HEAD` | none |
| `service` | `ZAPFAULT_SERVICE` | none |
| `debug` | `ZAPFAULT_DEBUG` | `false`: prints what the SDK does |
| `sampleRate` | `ZAPFAULT_SAMPLE_RATE` | `1`: the share of events sent |
| `transport` | `ZAPFAULT_TRANSPORT` | `"http"`; `"console"` prints events instead of sending them |
| `maxQueueSize` | | `100`: events waiting to be sent; more are dropped |
| `shutdownTimeout` | | `2000` milliseconds |
| `beforeSend` | | Called with each event and a hint before it is sent; return the event, changed or not, or `null` to drop it. `hint.originalException` is the error itself. |

## Types

The package is written in TypeScript and ships its types, so editors show
every option and function with its description. A misspelled option or level
is a compile error:

```ts
import * as zapfault from "@zapfault/node";
import type { Event, Hint } from "@zapfault/node";

class ClientGone extends Error {}

zapfault.init({
  sampleRate: 0.5,
  beforeSend: (event: Event, hint: Hint) => (hint.originalException instanceof ClientGone ? null : event),
});
zapfault.captureMessage("Payment provider is slow", "warn"); // error: "warn" is not a Level
```

## Functions

| Function | |
|---|---|
| `init(options?)` | Turns the SDK on. Calling it again replaces the earlier setup. |
| `captureException(error)` | Sends an error you caught, marked handled. Anything thrown works, not only `Error` objects. Returns the event ID. |
| `captureMessage(message, level = "info")` | Sends a message. `level` is `fatal`, `error`, `warning`, `info` or `debug`. Returns the event ID. |
| `flush(timeout = 2000)` | Resolves `true` once everything captured so far is sent, `false` if time ran out. |
| `close(timeout = 2000)` | Flushes, then turns the SDK off. |
| `isEnabled()` | Whether the SDK is on. |
