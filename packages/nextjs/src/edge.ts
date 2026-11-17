// Next.js's edge runtime has no Node APIs, so @zapfault/nextjs is not on
// there yet: every function does nothing, and instrumentation.ts can still
// import the package for both runtimes. The browser SDK is used for that, as
// it is off where there is no page.

export * from "@zapfault/browser";

export function captureRequestError(): void {}
