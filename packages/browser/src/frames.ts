// The browser's side of a stack frame. There is no source context here: the
// server will add it from source maps (Stage 7).

import type { Frame, StackLine } from "@zapfault/core";

export const EXTENSION = /^(?:chrome|moz|safari|safari-web)-extension:\/\//;

export function frame(line: StackLine): Frame {
  const item: Frame = { filename: filename(line.file), abs_path: line.file, in_app: inApp(line.file) };
  if (line.function) item.function = line.function;
  if (line.line !== undefined) item.lineno = line.line;
  if (line.column !== undefined) item.colno = line.column;
  return item;
}

/** The path, without the query string (cache busters) or the page's own origin. */
function filename(file: string): string {
  try {
    const url = new URL(file);
    if (url.protocol !== "http:" && url.protocol !== "https:") return file;
    return url.origin === location.origin ? url.pathname : url.host + url.pathname;
  } catch {
    return file;
  }
}

// Code the page loads over HTTP is the app's, except packages a dev server
// serves from node_modules; extensions, eval and native code are not.
function inApp(file: string): boolean {
  return /^https?:\/\//.test(file) && !/\/node_modules\//.test(file);
}
