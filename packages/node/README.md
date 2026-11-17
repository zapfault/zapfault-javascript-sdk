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

zapfault.captureMessage("Payment provider is slow", "warning");
```

Without a `dsn`, the SDK reads `ZAPFAULT_DSN`.

Events are sent in the background, so capturing never waits on the network.
The first event opens a connection, and events that follow within 30 seconds
reuse it, so HTTPS sets up once rather than per event; after 30 quiet seconds
it is closed, and none is open again until the next event. The SDK never keeps
your process running: when your app's own work is done, whatever is still
queued gets up to `shutdownTimeout` to go out, and then the process ends as
before. If your code calls `process.exit()` itself, call
`await zapfault.flush()` first.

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
| `beforeSend` | | Called with each event before it is sent; return it, changed or not, or `null` to drop it |

## Types

The package is written in TypeScript and ships its types, so editors show
every option and function with its description. A misspelled option or level
is a compile error:

```ts
import * as zapfault from "@zapfault/node";
import type { Event } from "@zapfault/node";

zapfault.init({
  sampleRate: 0.5,
  beforeSend: (event: Event) => (event.message?.includes("health check") ? null : event),
});
zapfault.captureMessage("Payment provider is slow", "warn"); // error: "warn" is not a Level
```

## Functions

| Function | |
|---|---|
| `init(options?)` | Turns the SDK on. Calling it again replaces the earlier setup. |
| `captureMessage(message, level = "info")` | Sends a message. `level` is `fatal`, `error`, `warning`, `info` or `debug`. Returns the event ID. |
| `flush(timeout = 2000)` | Resolves `true` once everything captured so far is sent, `false` if time ran out. |
| `close(timeout = 2000)` | Flushes, then turns the SDK off. |
| `isEnabled()` | Whether the SDK is on. |
