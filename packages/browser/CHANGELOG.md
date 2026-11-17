# Changelog

Versions follow [semver](https://semver.org); while they are 0.x, a minor
release may change the API. A function or option that is going away is marked
`@deprecated` first (editors show it struck through) and keeps working for at
least one more minor release (one more major release from 1.0).

## Unreleased

### Added
- `init`, `captureException`, `captureMessage`, `captureUnhandled`, `setUser`,
  `setTag`, `setTags`, `setContext`, `addBreadcrumb`, `withScope`, `flush`,
  `close`, `isEnabled`; `init` does nothing outside a browser.
- Errors and promise rejections nobody handles are reported; the console
  still shows them.
- Stack traces from Chrome, Edge, Firefox and Safari.
- The page URL, browser and operating system on every event.
- Breadcrumbs of clicks, page changes and console lines; integrations
  `clicks` and `navigation`.
- ResizeObserver warnings, `Script error.` and errors from browser extensions
  are not reported.
- Sending with `fetch` without a CORS preflight or cookies, at once when the
  page is hidden, with retries and 429/503 pauses.
- Types `Options`, `Integration`, `Level`, `Event`, `Hint`, `User`,
  `Breadcrumb`, `BreadcrumbType` and `Request`.
