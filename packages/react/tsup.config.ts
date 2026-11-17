import { defineConfig } from "tsup";

// @zapfault/browser stays a dependency, not bundled in: the app has one SDK,
// whichever package it imports.
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm", "cjs"],
  target: "es2020",
  platform: "browser",
  tsconfig: "./tsconfig.json",
  dts: {
    compilerOptions: {
      ignoreDeprecations: "6.0",
      paths: { "@zapfault/browser": ["../browser/src/index.ts"], "@zapfault/core": ["../core/src/index.ts"] },
    },
  },
  clean: true,
});
