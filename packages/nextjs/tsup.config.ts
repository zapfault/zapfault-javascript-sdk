import { defineConfig } from "tsup";

// The SDK packages stay dependencies, not bundled in, so the app has one SDK
// on the server and one in the browser.
const paths = {
  "@zapfault/browser": ["../browser/src/index.ts"],
  "@zapfault/core": ["../core/src/index.ts"],
  "@zapfault/node": ["../node/src/index.ts"],
  "@zapfault/react": ["../react/src/index.ts"],
};

export default defineConfig({
  entry: ["src/server.ts", "src/client.ts", "src/edge.ts"],
  format: ["esm", "cjs"],
  target: "es2020",
  tsconfig: "./tsconfig.json",
  dts: { entry: ["src/server.ts", "src/client.ts"], compilerOptions: { ignoreDeprecations: "6.0", paths } },
  clean: true,
});
