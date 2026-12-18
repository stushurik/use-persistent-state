/**
 * #47: the hooks read the storage through useSyncExternalStore. Hooks using
 * the same storage share it, other tabs are followed, and hydration renders
 * what the server rendered.
 */
import { TextEncoder } from 'util';

import { act, render, renderHook } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';

import { $Number, $String } from './dataTypes';
import { Storage as PersistentStorage } from './types';
import {
  persistValues as persistToLocalStorage,
  useLocalStorageState,
} from './useLocalStorageState';
import { usePersistentState } from './usePersistentState';
import {
  persistValues as persistSearchParams,
  useSearchParamsState,
} from './useSearchParamsState';
import { useSessionStorageState } from './useSessionStorageState';
import { resetUnsavedWebStorageValues } from './webStorage';

import type * as ReactDOMServer from 'react-dom/server';

// react-dom/server needs TextEncoder, which jsdom doesn't provide; it's
// required (not imported) so that this runs first
Object.assign(globalThis, { TextEncoder });
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { renderToString } = require('react-dom/server') as typeof ReactDOMServer;

const schema = { page: $Number({ defaultValue: 1 }), query: $String() };

/** Simulates another tab writing `value` under `key`. */
const writeFromAnotherTab = (
  area: globalThis.Storage,
  key: string,
  value: object | null,
) =>
  act(() => {
    const newValue = value === null ? null : JSON.stringify(value);
    if (newValue === null) area.removeItem(key);
    else area.setItem(key, newValue);
    window.dispatchEvent(
      new StorageEvent('storage', { key, newValue, storageArea: area }),
    );
  });

describe('external store (#47)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    resetUnsavedWebStorageValues();
    window.history.replaceState(null, '', '/list');
  });

  describe('hooks sharing a storage', () => {
    it('should keep two localStorage hooks with the same key in sync', () => {
      const header = renderHook(() =>
        useLocalStorageState(schema, { key: 'filters' }),
      );
      const page = renderHook(() =>
        useLocalStorageState(schema, { key: 'filters' }),
      );

      act(() => {
        page.result.current[1]({ query: 'shoes' });
      });

      expect(header.result.current[0]).toEqual({ page: 1, query: 'shoes' });
    });

    it('should not update a hook with another key', () => {
      const other = renderHook(() =>
        useLocalStorageState(schema, { key: 'other' }),
      );
      const state = other.result.current[0];
      const filters = renderHook(() =>
        useLocalStorageState(schema, { key: 'filters' }),
      );

      act(() => {
        filters.result.current[1]({ page: 3 });
      });

      expect(other.result.current[0]).toBe(state);
    });

    it('should keep two URL hooks in sync', () => {
      const first = renderHook(() => useSearchParamsState(schema));
      const second = renderHook(() => useSearchParamsState(schema));

      act(() => {
        first.result.current[1]({ page: 4 });
      });

      expect(second.result.current[0]).toEqual({ page: 4, query: null });
    });

    it('should update mounted hooks from the non-hook writers', () => {
      const local = renderHook(() =>
        useLocalStorageState(schema, { key: 'filters' }),
      );
      const url = renderHook(() => useSearchParamsState(schema));

      act(() => {
        persistToLocalStorage(schema, { query: 'hats' }, { key: 'filters' });
        persistSearchParams(schema, { page: 6 });
      });

      expect(local.result.current[0]).toEqual({ page: 1, query: 'hats' });
      expect(url.result.current[0]).toEqual({ page: 6, query: null });
    });

    it('should render the other component once for a write', () => {
      let renders = 0;
      function Header() {
        useLocalStorageState(schema, { key: 'filters' });
        renders += 1;
        return null;
      }
      render(<Header />);
      const { result } = renderHook(() =>
        useLocalStorageState(schema, { key: 'filters' }),
      );
      const start = renders;

      act(() => {
        result.current[1]({ page: 2 });
      });

      expect(renders - start).toBe(1);
    });
  });

  describe('other tabs', () => {
    it('should follow a localStorage change in another tab', () => {
      const { result } = renderHook(() =>
        useLocalStorageState(schema, { key: 'filters' }),
      );

      writeFromAnotherTab(localStorage, 'filters', { page: '8' });

      expect(result.current[0]).toEqual({ page: 8, query: null });
    });

    it('should read the defaults when another tab removes the key', () => {
      localStorage.setItem('filters', JSON.stringify({ page: '8' }));
      const { result } = renderHook(() =>
        useLocalStorageState(schema, { key: 'filters' }),
      );

      writeFromAnotherTab(localStorage, 'filters', null);

      expect(result.current[0]).toEqual({ page: 1, query: null });
    });

    it('should ignore other keys and the other storage area', () => {
      const { result } = renderHook(() =>
        useSessionStorageState(schema, { key: 'filters' }),
      );
      const state = result.current[0];

      writeFromAnotherTab(localStorage, 'filters', { page: '8' });
      writeFromAnotherTab(sessionStorage, 'other', { page: '9' });

      expect(result.current[0]).toBe(state);
    });

    it('should ignore storage events when the storage is inaccessible', () => {
      const { result } = renderHook(() =>
        useLocalStorageState(schema, { key: 'filters' }),
      );
      const state = result.current[0];
      // e.g. storage blocked by the browser settings after the page loaded
      const getter = jest
        .spyOn(window, 'localStorage', 'get')
        .mockImplementation(() => {
          throw new DOMException('Blocked', 'SecurityError');
        });

      act(() => {
        window.dispatchEvent(new StorageEvent('storage', { key: 'filters' }));
      });
      getter.mockRestore();

      expect(result.current[0]).toBe(state);
    });

    it('should stop listening after unmount', () => {
      const removeEventListener = jest.spyOn(window, 'removeEventListener');
      const { unmount } = renderHook(() =>
        useLocalStorageState(schema, { key: 'filters' }),
      );

      unmount();

      expect(removeEventListener).toHaveBeenCalledWith(
        'storage',
        expect.any(Function),
      );
      removeEventListener.mockRestore();
    });
  });

  describe('hydration', () => {
    const hydrate = (element: React.ReactElement) => {
      const container = document.createElement('div');
      // what the server rendered: it can't read localStorage or (here) the URL
      container.innerHTML = renderToString(element);
      const html = container.innerHTML;
      // React reports hydration mismatches through console.error and
      // onRecoverableError
      const consoleError = jest
        .spyOn(console, 'error')
        .mockImplementation(() => {});
      const recoverableErrors: unknown[] = [];

      act(() => {
        hydrateRoot(container, element, {
          onRecoverableError: (error) => recoverableErrors.push(error),
        });
      });

      const errors = [...consoleError.mock.calls, ...recoverableErrors];
      consoleError.mockRestore();
      return { html, container, errors };
    };

    it('should hydrate localStorage state without a mismatch, then show the stored value', () => {
      localStorage.setItem('filters', JSON.stringify({ page: '5' }));
      function Page() {
        const [state] = useLocalStorageState(schema, { key: 'filters' });
        return <p>page {state.page}</p>;
      }

      const { html, container, errors } = hydrate(<Page />);

      expect(html).toBe('<p>page <!-- -->1</p>');
      expect(errors).toEqual([]);
      expect(container.textContent).toBe('page 5');
    });

    it('should hydrate URL state without a mismatch, then show the URL value', () => {
      window.history.replaceState(null, '', '/list?page=7');
      function Page() {
        const [state] = useSearchParamsState(schema);
        return <p>page {state.page}</p>;
      }

      const { errors, container } = hydrate(<Page />);

      expect(errors).toEqual([]);
      expect(container.textContent).toBe('page 7');
    });

    it("should use a custom storage's getServerValue on the server", () => {
      const storage: PersistentStorage<'page' | 'query'> = {
        get: (key) => (key === 'page' ? '3' : null),
        getServerValue: (key) => (key === 'page' ? '2' : null),
        save: () => {},
      };
      function Page() {
        const [state] = usePersistentState(schema, storage);
        return <p>{state.page}</p>;
      }

      expect(renderToString(<Page />)).toBe('<p>2</p>');
    });

    it('should use get on the server without getServerValue', () => {
      function Page() {
        const [state] = usePersistentState(schema, {
          get: (key) => (key === 'page' ? '3' : null),
          save: () => {},
        });
        return <p>{state.page}</p>;
      }

      expect(renderToString(<Page />)).toBe('<p>3</p>');
    });
  });

  describe('custom storages', () => {
    const createStore = () => {
      let data: Record<string, string | undefined> = {};
      const listeners = new Set<() => void>();
      return {
        storage: {
          get: (key: string) => data[key] ?? null,
          save: (next: object) => {
            data = next as typeof data;
          },
          subscribe: (listener: () => void) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
          },
        },
        /** a change made outside the hook */
        set: (next: typeof data) =>
          act(() => {
            data = next;
            listeners.forEach((listener) => listener());
          }),
        listeners,
      };
    };

    it('should follow outside changes of a storage with subscribe', () => {
      const store = createStore();
      const { result } = renderHook(() =>
        usePersistentState(schema, store.storage),
      );

      store.set({ page: '4' });

      expect(result.current[0]).toEqual({ page: 4, query: null });
    });

    it('should unsubscribe on unmount', () => {
      const store = createStore();
      const { unmount } = renderHook(() =>
        usePersistentState(schema, store.storage),
      );

      expect(store.listeners.size).toBe(1);
      unmount();
      expect(store.listeners.size).toBe(0);
    });

    it('should keep the written state of a write-only storage without subscribe', () => {
      const save = jest.fn();
      const { result } = renderHook(() =>
        usePersistentState(schema, { get: () => null, save }),
      );

      act(() => {
        result.current[1]({ page: 3 });
      });

      expect(result.current[0]).toEqual({ page: 3, query: null });
      expect(save).toHaveBeenCalledWith({ page: '3', query: undefined });
    });
  });
});
