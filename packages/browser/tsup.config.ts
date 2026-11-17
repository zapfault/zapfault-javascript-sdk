import { defineConfig } from "tsup";

// @zapfault/core (a tsconfig path to its source) is bundled in, so the app
// installs one package with no dependencies.
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm", "cjs"],
  target: "es2020",
  platform: "browser",
  tsconfig: "./tsconfig.json",
  dts: {
    compilerOptions: { ignoreDeprecations: "6.0", paths: { "@zapfault/core": ["../core/src/index.ts"] } },
  },
  clean: true,
});
