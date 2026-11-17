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
  write(`[zapfault] ${message}`);
}

let writing = false;

/** Prints to stderr; console breadcrumbs skip what the SDK itself prints. */
export function write(text: string): void {
  writing = true;
  try {
    console.error(text);
  } catch {
  } finally {
    writing = false;
  }
}

export function isWriting(): boolean {
  return writing;
}
