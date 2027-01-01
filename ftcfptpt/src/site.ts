/// <reference types="vite/client" />

export function siteUrl(path: string) {
  return import.meta.env.BASE_URL + path.replace(/^\//, "");
}

export function currentPath() {
  const { pathname } = window.location;
  const base = import.meta.env.BASE_URL;
  const path = pathname.startsWith(base) ? "/" + pathname.slice(base.length) : pathname;
  return path.replace(/\/$/, "") || "/";
}
