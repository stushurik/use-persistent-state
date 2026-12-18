import { useCallback, useEffect, useMemo, useState } from 'react';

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

export function useSearchParams(): [
  URLSearchParams,
  (nextInit: QueryInit, options?: SetQueryOptions) => void,
] {
  const [queryString, setQueryString] = useState(() =>
    isBrowser() ? window.location.search : '',
  );

  useEffect(() => {
    const onPopState = () => {
      setQueryString(window.location.search);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const searchParams = useMemo(
    () => new URLSearchParams(queryString),
    [queryString],
  );

  const setQuery = useCallback(
    (nextInit: QueryInit, options?: SetQueryOptions) => {
      const nextParams = setURLSearchParams(nextInit, options);

      setQueryString(nextParams);
    },
    [],
  );

  return [searchParams, setQuery];
}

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

  return search;
};
