// Node's side of a stack frame: a path that is the same on every machine,
// whether it is the app's own code, and the source lines around it.

import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Frame, StackLine } from "@zapfault/core";

const CONTEXT_LINES = 5;
const MAX_FILE = 1_000_000;
const MAX_LINE = 300; // a minified line says nothing past this
const CACHE = 100;

const cache = new Map<string, string[] | null>(); // path → its lines, null if unreadable

export function frame(line: StackLine): Frame {
  const path = toPath(line.file);
  const app = inApp(path);
  const item: Frame = { filename: displayPath(path), abs_path: path, in_app: app };
  if (line.function) item.function = line.function;
  if (line.line !== undefined) item.lineno = line.line;
  if (line.column !== undefined) item.colno = line.column;
  if (app && line.line) addContext(item, path, line.line);
  return item;
}

function toPath(file: string): string {
  if (!file.startsWith("file://")) return file;
  try {
    return fileURLToPath(file);
  } catch {
    return file;
  }
}

// Node's own files are "node:internal/…"; eval and native code have no path.
function inApp(path: string): boolean {
  return isFile(path) && !/[\\/]node_modules[\\/]/.test(path);
}

function isFile(path: string): boolean {
  return path.startsWith("/") || /^[A-Za-z]:[\\/]/.test(path);
}

/** Relative to the app (where it was started), or to node_modules. */
function displayPath(path: string): string {
  const slashed = path.replace(/\\/g, "/");
  const i = slashed.lastIndexOf("/node_modules/");
  if (i >= 0) return slashed.slice(i + "/node_modules/".length);
  const cwd = `${process.cwd().replace(/\\/g, "/")}/`;
  return slashed.startsWith(cwd) ? slashed.slice(cwd.length) : slashed;
}

function addContext(item: Frame, path: string, lineno: number): void {
  const lines = source(path);
  if (!lines || lineno > lines.length) return;
  const i = lineno - 1;
  item.pre_context = lines.slice(Math.max(0, i - CONTEXT_LINES), i).map(clip);
  item.context_line = clip(lines[i] ?? "");
  item.post_context = lines.slice(i + 1, i + 1 + CONTEXT_LINES).map(clip);
}

function source(path: string): string[] | null {
  let lines = cache.get(path);
  if (lines !== undefined) return lines;
  try {
    lines = statSync(path).size > MAX_FILE ? null : readFileSync(path, "utf8").split(/\r?\n/);
  } catch {
    lines = null;
  }
  if (cache.size >= CACHE) cache.delete(cache.keys().next().value as string);
  cache.set(path, lines);
  return lines;
}

function clip(line: string): string {
  return line.length > MAX_LINE ? `${line.slice(0, MAX_LINE)}…` : line;
}
