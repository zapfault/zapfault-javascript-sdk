// The DSN says where to send events and with which key:
// https://<public_key>@<host>[:<port>][/<prefix>]/<project_id>

export interface Dsn {
  publicKey: string;
  endpoint: string;
}

/** Throws an Error saying what is wrong. */
export function parseDsn(value: string): Dsn {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error("it is not a URL with a valid host and port");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("it must start with http:// or https://");
  }
  if (!url.hostname) throw new Error("it has no host");
  if (!/^[0-9a-f]{32}$/.test(url.username)) {
    throw new Error("the public key before @ must be 32 lowercase hex characters");
  }
  const path = url.pathname.replace(/\/+$/, "").split("/");
  const project = path.pop() ?? "";
  if (!/^[0-9]+$/.test(project)) throw new Error("it must end with the project ID, a number");
  return {
    publicKey: url.username,
    endpoint: `${url.protocol}//${url.host}${path.join("/")}/api/ingest/v1/${project}/envelope`,
  };
}
