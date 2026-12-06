// Turns a thrown value into the protocol's exception values: the chain of
// causes, root cause first, each with its frames. The platform turns each
// stack line into a frame (paths, in_app, source lines).

import type { Exception, Frame } from "./protocol";
import { parseStack, type StackLine } from "./stack";

export type ToFrame = (line: StackLine) => Frame;

const MAX_CHAIN = 10;
export const MAX_FRAMES = 100;
export const MAX_VALUE = 8192;

export function exceptionValues(error: unknown, toFrame: ToFrame): Exception[] {
  const chain: unknown[] = [error]; // even null: throw null is still an error
  for (let e = error; isError(e); ) {
    const current: Error = e;
    e = read(() => current.cause);
    if (e == null || chain.includes(e) || chain.length >= MAX_CHAIN) break;
    chain.push(e);
  }
  return chain.reverse().map((e) => exception(e, toFrame));
}

export function isError(value: unknown): value is Error {
  return value instanceof Error || Object.prototype.toString.call(value) === "[object Error]";
}

export function truncate(text: string, limit: number): string {
  if (text.length <= limit) return text;
  let end = limit - 1;
  if (/[\uD800-\uDBFF]/.test(text[end - 1] ?? "")) end--; // don't cut a character in two
  return `${text.slice(0, end)}…`;
}

function exception(error: unknown, toFrame: ToFrame): Exception {
  if (!isError(error)) return { type: "Error", value: truncate(text(error), MAX_VALUE) }; // throw "oops"
  const value: Exception = { type: read(() => typeName(error)) ?? "Error" };
  const message = read(() => String(error.message ?? ""));
  if (message) value.value = truncate(message, MAX_VALUE);
  const stack = read(() => error.stack);
  let frames = typeof stack === "string" ? parseStack(stack).map(toFrame) : [];
  if (frames.length > MAX_FRAMES) {
    // Keep where it started and where it threw; deep recursion is in between.
    const half = MAX_FRAMES / 2;
    value.stacktrace = { frames: [], frames_omitted: [half, frames.length - half] };
    frames = [...frames.slice(0, half), ...frames.slice(-half)];
  }
  if (frames.length) value.stacktrace = { ...value.stacktrace, frames };
  return value;
}

// `class PaymentError extends Error {}` keeps the name "Error"; its class says more.
function typeName(error: Error): string {
  if (error.name && error.name !== "Error") return String(error.name);
  const name = error.constructor?.name;
  return name && name !== "Object" ? name : "Error";
}

function text(value: unknown): string {
  if (typeof value !== "object") return String(value);
  return read(() => JSON.stringify(value)) ?? Object.prototype.toString.call(value);
}

/** A getter the app wrote can throw; that part is then left out. */
function read<T>(get: () => T): T | undefined {
  try {
    return get();
  } catch {
    return undefined;
  }
}
