// The SDK's own messages, printed to stderr as "[zapfault] ...".

let enabled = false;
const warned = new Set<string>();

export function setDebug(on: boolean): void {
  enabled = on;
}

/** Prints only with debug: true. */
export function debug(message: string): void {
  if (enabled) print(message);
}

/** Prints even without debug, but each message only once. */
export function warnOnce(message: string): void {
  if (warned.has(message)) return;
  warned.add(message);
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
  try {
    console.error(`[zapfault] ${message}`);
  } catch {}
}
