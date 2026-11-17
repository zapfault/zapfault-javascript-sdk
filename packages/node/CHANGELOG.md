# Changelog

Versions follow [semver](https://semver.org); while they are 0.x, a minor
release may change the API. A function or option that is going away is marked
`@deprecated` first (editors show it struck through) and keeps working for at
least one more minor release (one more major release from 1.0).

## Unreleased

### Added
- `init`, `captureException`, `captureMessage`, `flush`, `close`, `isEnabled`.
- Uncaught errors and unhandled rejections are reported, and Node still
  prints and exits as it would without the SDK.
- Stack traces with `cause` chains and source lines; `node_modules` frames
  marked as library code.
- Sending tries again after a network error or a 5xx, and pauses when the
  server answers 429 or 503. Events captured before `process.exit()` are sent.
- Options `dsn`, `enabled`, `debug`, `environment`, `release`, `service`,
  `sampleRate`, `transport`, `maxQueueSize`, `shutdownTimeout`, `beforeSend`,
  each also read from `ZAPFAULT_*` where it has a variable.
- Types `Options`, `Level`, `Event` and `Hint`.
