# Changelog

Versions follow [semver](https://semver.org); while they are 0.x, a minor
release may change the API. A function or option that is going away is marked
`@deprecated` first (editors show it struck through) and keeps working for at
least one more minor release (one more major release from 1.0).

## Unreleased

### Added
- `init`, `captureMessage`, `flush`, `close`, `isEnabled`.
- Options `dsn`, `enabled`, `debug`, `environment`, `release`, `service`,
  `sampleRate`, `transport`, `maxQueueSize`, `shutdownTimeout`, `beforeSend`,
  each also read from `ZAPFAULT_*` where it has a variable.
- Types `Options`, `Level` and `Event`.
