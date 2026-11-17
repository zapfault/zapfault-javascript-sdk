# Zapfault JavaScript SDKs

| Package | For |
|---|---|
| [`@zapfault/node`](packages/node) | Node.js apps, scripts and servers, and Express |
| [`@zapfault/browser`](packages/browser) | Web pages |
| [`@zapfault/react`](packages/react) | React apps: the browser SDK and an error boundary |
| [`@zapfault/nextjs`](packages/nextjs) | Next.js apps, on the server and in the browser |

`packages/core` holds what Node and the browser share; it is bundled into
`@zapfault/node` and `@zapfault/browser`, not published. React and Next.js
depend on those two.

```sh
pnpm install
pnpm check   # types and lint
pnpm build   # packages/*/dist
```

Building needs Node 22+; the packages run on Node 18.19+.
