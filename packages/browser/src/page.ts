// What a page tells about itself: the browser and system it runs on (once per
// envelope), and the page's address (on each event).

import { type Event, filterQuery, type Resolved } from "@zapfault/core";

// The first that matches: Edge and Opera also say Chrome, Chrome also says Safari.
const BROWSERS: Array<[string, RegExp]> = [
  ["Edge", /Edg(?:e|A|iOS)?\/([\d.]+)/],
  ["Opera", /OPR\/([\d.]+)/],
  ["Firefox", /(?:Firefox|FxiOS)\/([\d.]+)/],
  ["Chrome", /(?:Chrome|CriOS)\/([\d.]+)/],
  ["Safari", /Version\/([\d.]+).*Safari/],
];
const SYSTEMS: Array<[string, RegExp]> = [
  ["Windows", /Windows NT/],
  ["iOS", /iPhone|iPad|iPod/],
  ["macOS", /Mac OS X/],
  ["Android", /Android/],
  ["ChromeOS", /CrOS/],
  ["Linux", /Linux/],
];

export function resource(options: Resolved) {
  const agent = navigator.userAgent;
  const found = BROWSERS.find(([, pattern]) => pattern.test(agent));
  const system = SYSTEMS.find(([, pattern]) => pattern.test(agent));
  return {
    service: options.service,
    release: options.release,
    environment: options.environment,
    browser: found ? { name: found[0], version: found[1].exec(agent)?.[1] } : undefined,
    os: system ? { name: system[0] } : undefined,
  };
}

/** The page the error happened on, without its #fragment (it can hold tokens). */
export function page(event: Event): void {
  if (event.request) return;
  event.request = {
    url: location.origin + location.pathname,
    headers: { "User-Agent": navigator.userAgent },
  };
  if (location.search.length > 1) event.request.query_string = filterQuery(location.search.slice(1));
}

/** A console call's arguments as one line of text. */
export function format(...args: unknown[]): string {
  return args.map(text).join(" ");
}

function text(value: unknown): string {
  if (typeof value === "string") return value;
  if (value instanceof Error) return `${value.name}: ${value.message}`;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}
