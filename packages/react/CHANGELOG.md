# Changelog

Versions follow [semver](https://semver.org); while they are 0.x, a minor
release may change the API. A function or option that is going away is marked
`@deprecated` first (editors show it struck through) and keeps working for at
least one more minor release (one more major release from 1.0).

## Unreleased

### Added
- Everything `@zapfault/browser` has.
- `ErrorBoundary` with `fallback` (an element or a function given `error` and
  `resetError`) and `onError`; errors carry the component stack.
- `reactErrorHandler(callback?)` for React 19's `onUncaughtError` and
  `onCaughtError`.
