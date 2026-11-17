// Values whose names look secret are sent as "[Filtered]", the same list as
// the Python SDK's.

const SENSITIVE = [
  "password",
  "passwd",
  "pwd",
  "secret",
  "token",
  "api_key",
  "apikey",
  "access_key",
  "private_key",
  "auth",
  "cookie",
  "session",
  "csrf",
  "xsrf",
  "credit_card",
  "card_number",
  "cvv",
  "ssn",
];

export function isSensitive(name: string): boolean {
  const lower = name.toLowerCase();
  return SENSITIVE.some((s) => lower.includes(s));
}

/** "q=shoes&token=abc" → "q=shoes&token=[Filtered]". */
export function filterQuery(query: string): string {
  return query
    .split("&")
    .map((part) => {
      const at = part.indexOf("=");
      if (at < 0) return part;
      let key = part.slice(0, at);
      try {
        key = decodeURIComponent(key.replace(/\+/g, " "));
      } catch {}
      return isSensitive(key) ? `${part.slice(0, at)}=[Filtered]` : part;
    })
    .join("&");
}
