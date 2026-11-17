# Changelog

Versions follow [semver](https://semver.org); while they are 0.x, a minor
release may change the API. A function or option that is going away is marked
`@deprecated` first (editors show it struck through) and keeps working for at
least one more minor release (one more major release from 1.0).

## Unreleased

### Added
- `@zapfault/nextjs`: everything `@zapfault/node` has, and
  `captureRequestError` for Next's `onRequestError`: errors in server
  components, route handlers, server actions and the proxy, with the route;
  Next's control-flow errors are left out.
- `@zapfault/nextjs/client`: everything `@zapfault/react` has.
- On the edge runtime every function does nothing.
