import { NavigationError } from '@angular/router';

const RELOAD_KEY = 'stale_build_reload';
const RELOAD_COOLDOWN_MS = 15_000;
const MISSING_CHUNK = /dynamically imported module|importing a module script failed/i;

export function isMissingChunk(error: unknown): boolean {
  return error instanceof Error && MISSING_CHUNK.test(error.message);
}

export function reloadOnStaleBuild({ error, url }: NavigationError): void {
  if (!isMissingChunk(error)) return;
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
    if (Date.now() - last < RELOAD_COOLDOWN_MS) return;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    return;
  }
  window.history.pushState(null, '', `${window.location.pathname}${window.location.search}#${url}`);
  window.location.reload();
}
