// The SDK's own messages, printed to stderr as "[zapfault] ...".

import { state } from "./state";

export function setDebug(on: boolean): void {
  state.debug = on;
}

/** Prints only with debug: true. */
export function debug(message: string): void {
  if (state.debug) print(message);
}

/** Prints even without debug, but each message only once. */
export function warnOnce(message: string): void {
  if (state.warned.has(message)) return;
  state.warned.add(message);
  print(`warning: ${message}`);
}

export function describe(error: unknown): string {
  if (error instanceof Error) {
    const code = (error as { code?: unknown }).code;
    return `${error.name}${code ? ` ${code}` : ""}: ${error.message}`;
  }
  return String(error);
}

function print(message: string): void {
  write(`[zapfault] ${message}`);
}

/** Prints to stderr; console breadcrumbs skip what the SDK itself prints. */
export function write(text: string): void {
  state.writing = true;
  try {
    console.error(text);
  } catch {
  } finally {
    state.writing = false;
  }
}

export function isWriting(): boolean {
  return state.writing;
}
