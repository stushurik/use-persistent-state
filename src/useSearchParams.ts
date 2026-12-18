import { isBrowser } from './environment';

// Everything setURLSearchParams accepts: a plain object (null/undefined
// values are dropped, the rest are stringified), a query string with or
// without "?", or a URLSearchParams instance.
type QueryInit =
  | Record<string, string | number | boolean | null | undefined>
  | string
  | URLSearchParams;

export interface SetQueryOptions {
  /**
   * `'push'` (default) adds a browser history entry for the update, so the
   * back button returns to the previous state; `'replace'` replaces the
   * current entry.
   */
  history?: 'push' | 'replace';
}

/*
 * The URL as an external store, shared by every hook on the page: writes
 * through `setURLSearchParams` (hooks and `persistSearchParams`) and
 * back/forward navigation (`popstate`) notify all subscribers.
 */
const urlListeners = new Set<() => void>();

const notifyUrlListeners = () => urlListeners.forEach((listener) => listener());

/** Subscribes to URL changes; the `popstate` listener exists while anyone listens. */
export const subscribeToUrl = (listener: () => void) => {
  if (urlListeners.size === 0) {
    window.addEventListener('popstate', notifyUrlListeners);
  }
  urlListeners.add(listener);

  return () => {
    urlListeners.delete(listener);
    if (urlListeners.size === 0) {
      window.removeEventListener('popstate', notifyUrlListeners);
    }
  };
};

let cachedSearch: string | undefined;
let cachedParams = new URLSearchParams();

/** The current query params, parsed once per query string. */
export const getCurrentSearchParams = (): URLSearchParams => {
  const search = isBrowser() ? window.location.search : '';

  if (search !== cachedSearch) {
    cachedSearch = search;
    cachedParams = new URLSearchParams(search);
  }

  return cachedParams;
};

export const setURLSearchParams = (
  nextInit: QueryInit,
  options?: SetQueryOptions,
) => {
  if (!isBrowser()) return '';

  let nextParams: string;

  if (typeof nextInit === 'string') {
    nextParams = nextInit.startsWith('?') ? nextInit : `?${nextInit}`;
  } else if (nextInit instanceof URLSearchParams) {
    nextParams = `?${nextInit.toString()}`;
  } else {
    const params = new URLSearchParams();
    for (const key in nextInit) {
      const value = nextInit[key];
      if (value !== undefined && value !== null) {
        params.set(key, String(value));
      }
    }
    nextParams = `?${params.toString()}`;
  }

  const search = nextParams === '?' ? '' : nextParams;
  const { pathname, hash } = window.location;
  const newUrl = `${pathname}${search}${hash}`;

  // keep history.state: routers (React Router, Next.js, ...) store their data there
  if (options?.history === 'replace') {
    window.history.replaceState(window.history.state, '', newUrl);
  } else {
    window.history.pushState(window.history.state, '', newUrl);
  }

  notifyUrlListeners();

  return search;
};
