// What the SDK sends, as types: the wire format of docs/PROTOCOL.md.

export type Level = "fatal" | "error" | "warning" | "info" | "debug";

export interface Frame {
  filename?: string;
  abs_path?: string;
  function?: string;
  lineno?: number;
  colno?: number;
  in_app?: boolean;
  pre_context?: string[];
  context_line?: string;
  post_context?: string[];
}

export interface Exception {
  type: string;
  value?: string;
  mechanism?: { type: string; handled: boolean };
  stacktrace?: { frames: Frame[]; frames_omitted?: [number, number] };
}

/** Who was affected. */
export interface User {
  id?: string | number;
  email?: string;
  username?: string;
  ip_address?: string;
  /** Anything else about them, like { plan: "pro" }. */
  attributes?: Record<string, unknown>;
}

export type BreadcrumbType = "default" | "http" | "navigation" | "ui" | "query" | "log";

/** Something that happened; the latest ones are sent with the next error. */
export interface Breadcrumb {
  message?: string;
  category?: string;
  level?: Level;
  type?: BreadcrumbType;
  data?: Record<string, unknown>;
}

/** What `beforeSend` gets with an event: the value that was thrown or captured. */
export interface Hint {
  originalException?: unknown;
}

/** One error or message, as `beforeSend` sees it. */
export interface Event {
  type: "error";
  event_id: string;
  timestamp: string;
  level: Level;
  platform: "node" | "browser";
  message?: string;
  exception?: { values: Exception[] };
  user?: {
    id?: string;
    email?: string;
    username?: string;
    ip_address?: string;
    attributes?: Record<string, unknown>;
  };
  tags?: Record<string, string>;
  contexts?: Record<string, unknown>;
  breadcrumbs?: Array<Breadcrumb & { timestamp: string }>;
  /** The route or job being handled, as written: "GET /orders/:id". */
  route?: string;
  request?: Request;
  _meta?: { message?: { truncated_from: number } };
}

/** The request being handled, without secrets: no body or cookies, credential headers dropped. */
export interface Request {
  method?: string;
  /** Without the query string. */
  url?: string;
  query_string?: string;
  headers?: Record<string, string>;
}

export interface Resource {
  service?: string;
  release?: string;
  environment?: string;
  host?: string;
  runtime?: { name: string; version: string };
  os?: { name: string; version?: string };
  browser?: { name: string; version?: string };
}

export interface Envelope {
  protocol: 1;
  sent_at?: string;
  sdk: { name: string; version: string };
  resource: Resource;
  items: Event[];
}
