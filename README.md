# Zapfault JavaScript SDKs

| Package | For |
|---|---|
| [`@zapfault/node`](packages/node) | Node.js apps, scripts and servers |

`packages/core` holds what Node and the browser share; it is bundled into each
package, not published.

```sh
pnpm install
pnpm check   # types and lint
pnpm build   # packages/*/dist
```

Building needs Node 22+; the packages run on Node 18.19+.
