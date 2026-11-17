// Breadcrumbs only a page has: what was clicked, and where the page went.
// Only the element and the path are kept, never what the page shows or the
// user typed.

import { addBreadcrumb, filterQuery, getClient, isPatched, mark } from "@zapfault/core";
import type { Integration } from "./index";

function on(name: Integration): boolean {
  const client = getClient();
  return !!client && !client.options.disabledIntegrations.includes(name);
}

/** A click becomes "ui.click" with the element, like "div.cart > button#checkout". */
export function patchClicks(): void {
  document.addEventListener(
    "click",
    (event) => {
      if (!on("clicks")) return;
      const target = selector(event.target);
      if (target) addBreadcrumb({ message: target, category: "ui.click", type: "ui" });
    },
    { capture: true, passive: true }, // before the app can stop it
  );
}

// The element and up to four parents: tag, then #id or two .classes.
function selector(node: EventTarget | null): string | undefined {
  const parts: string[] = [];
  for (
    let el = node instanceof Element ? node : null;
    el && el.tagName !== "HTML" && parts.length < 5;
    el = el.parentElement
  ) {
    let part = el.tagName.toLowerCase();
    if (el.id) part += `#${el.id}`;
    else for (const name of Array.from(el.classList).slice(0, 2)) part += `.${name}`;
    parts.unshift(part);
    if (el.id) break; // unique enough
  }
  return parts.join(" > ") || undefined;
}

let last = "";

/** pushState, replaceState and the back button become "navigation" with from and to. */
export function patchHistory(): void {
  last = location.href;
  for (const method of ["pushState", "replaceState"] as const) {
    const original = history[method];
    if (isPatched(original)) continue;
    const wrapped = function (this: History, ...args: Parameters<History["pushState"]>): void {
      original.apply(this, args);
      navigated();
    };
    mark(wrapped);
    history[method] = wrapped;
  }
  window.addEventListener("popstate", navigated);
}

function navigated(): void {
  const from = last;
  last = location.href;
  if (from === last || !on("navigation")) return;
  try {
    addBreadcrumb({ category: "navigation", type: "navigation", data: { from: path(from), to: path(last) } });
  } catch {}
}

// Without the origin and #fragment; secret-looking query values filtered.
function path(href: string): string {
  const url = new URL(href);
  return url.pathname + (url.search.length > 1 ? `?${filterQuery(url.search.slice(1))}` : "");
}
