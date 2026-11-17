// The SDK's state, kept on globalThis. An app can load more than one copy of
// the SDK: Next.js bundles it into each server chunk, and one process can load
// both the CommonJS and the ES module build. Every copy must see the one init.

import type { Client } from "./client";
import type { Scope, ScopeStorage } from "./scope";

interface State {
  client?: Client;
  global?: Scope; // the process-wide scope, made by the first use
  storage?: ScopeStorage;
  errorScopes: WeakMap<object, Scope>; // an error → the scope it left
  captured: WeakSet<object>; // errors already sent
  debug: boolean;
  warned: Set<string>;
  writing: boolean; // the SDK is printing: not a console breadcrumb
}

const KEY = Symbol.for("zapfault.state");
const holder = globalThis as { [KEY]?: State };

if (!holder[KEY]) {
  holder[KEY] = {
    errorScopes: new WeakMap(),
    captured: new WeakSet(),
    debug: false,
    warned: new Set(),
    writing: false,
  };
}
export const state: State = holder[KEY];
