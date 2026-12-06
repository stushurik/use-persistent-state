import { act, renderHook, waitFor } from '@testing-library/react';

import { $Number, $String, $StringArray } from './dataTypes';
import { Storage } from './types';
import { useLocalStorageState } from './useLocalStorageState';
import { usePersistentState } from './usePersistentState';
import { useSearchParamsState } from './useSearchParamsState';

describe('external storage changes', () => {
  describe('useSearchParamsState', () => {
    beforeEach(() => {
      window.history.replaceState(null, '', '/list?page=1');
    });

    it('should update state on browser back/forward', async () => {
      const { result } = renderHook(() =>
        useSearchParamsState({ page: $Number({ defaultValue: 1 }) }),
      );

      act(() => {
        result.current[1]({ page: 2 });
      });

      expect(result.current[0].page).toBe(2);

      act(() => {
        window.history.back();
      });

      await waitFor(() => expect(window.location.search).toBe('?page=1'));
      await waitFor(() => expect(result.current[0].page).toBe(1));

      act(() => {
        window.history.forward();
      });

      await waitFor(() => expect(result.current[0].page).toBe(2));
    });

    it('should keep working after a back navigation', async () => {
      const { result } = renderHook(() =>
        useSearchParamsState({ page: $Number({ defaultValue: 1 }) }),
      );

      act(() => {
        result.current[1]({ page: 2 });
      });
      act(() => {
        window.history.back();
      });
      await waitFor(() => expect(result.current[0].page).toBe(1));

      act(() => {
        result.current[1]((old) => ({ page: old.page + 10 }));
      });

      expect(result.current[0].page).toBe(11);
      expect(window.location.search).toBe('?page=11');
    });
  });

  describe('useLocalStorageState', () => {
    const schema = { count: $Number({ defaultValue: 0 }) };

    beforeEach(() => {
      localStorage.clear();
      localStorage.setItem('user-1', JSON.stringify({ count: '1' }));
      localStorage.setItem('user-2', JSON.stringify({ count: '2' }));
    });

    it('should load data of the new key when the key changes', () => {
      const { result, rerender } = renderHook(
        ({ key }) => useLocalStorageState(schema, { key }),
        { initialProps: { key: 'user-1' } },
      );

      expect(result.current[0]).toEqual({ count: 1 });

      rerender({ key: 'user-2' });

      expect(result.current[0]).toEqual({ count: 2 });
    });

    it('should write to the new key after the key changes', () => {
      const { result, rerender } = renderHook(
        ({ key }) => useLocalStorageState(schema, { key }),
        { initialProps: { key: 'user-1' } },
      );

      rerender({ key: 'user-2' });

      act(() => {
        result.current[1]((old) => ({ count: old.count + 10 }));
      });

      expect(result.current[0]).toEqual({ count: 12 });
      expect(JSON.parse(localStorage.getItem('user-2')!)).toEqual({
        count: '12',
      });
      expect(JSON.parse(localStorage.getItem('user-1')!)).toEqual({
        count: '1',
      });
    });

    it('should use defaults for a new key without data', () => {
      const { result, rerender } = renderHook(
        ({ key }) => useLocalStorageState(schema, { key }),
        { initialProps: { key: 'user-1' } },
      );

      rerender({ key: 'user-3' });

      expect(result.current[0]).toEqual({ count: 0 });
    });
  });

  describe('usePersistentState', () => {
    it('should pick up values when a custom storage changes', () => {
      const createStorage = (values: Record<string, string>): Storage => ({
        get: (key) => values[key] ?? null,
        save: () => {},
      });

      const { result, rerender } = renderHook(
        ({ storage }) =>
          usePersistentState({ count: $Number({ defaultValue: 0 }) }, storage),
        { initialProps: { storage: createStorage({ count: '1' }) } },
      );

      expect(result.current[0]).toEqual({ count: 1 });

      rerender({ storage: createStorage({ count: '5' }) });

      expect(result.current[0]).toEqual({ count: 5 });
    });

    it('should not re-read its own writes, even lossy ones', () => {
      localStorage.clear();

      const { result } = renderHook(() =>
        useLocalStorageState(
          { tags: $StringArray({ defaultValue: ['default'] }) },
          { key: 'own-writes' },
        ),
      );

      act(() => {
        result.current[1]({ tags: [] });
      });

      // [] is stored as '' (indistinguishable from "missing", see #12), but the
      // in-memory value must not snap back to the default
      expect(result.current[0]).toEqual({ tags: [] });
    });
  });

  describe("emptyValues: 'preserve'", () => {
    it('should not re-read its own empty writes', () => {
      window.history.replaceState(null, '', '/list?query=shoes');

      const { result } = renderHook(() =>
        useSearchParamsState(
          { query: $String({ defaultValue: 'all' }) },
          { emptyValues: 'preserve' },
        ),
      );

      act(() => {
        result.current[1]({ query: '' });
      });

      expect(result.current[0]).toEqual({ query: '' });
      expect(new URLSearchParams(window.location.search).get('query')).toBe('');
    });

    it('should tell an external change between empty and missing apart', () => {
      window.history.replaceState(null, '', '/list?query=');

      const { result } = renderHook(() =>
        useSearchParamsState(
          { query: $String({ defaultValue: 'all' }) },
          { emptyValues: 'preserve' },
        ),
      );

      expect(result.current[0]).toEqual({ query: '' });

      act(() => {
        window.history.pushState(null, '', '/list');
        window.dispatchEvent(new PopStateEvent('popstate'));
      });

      expect(result.current[0]).toEqual({ query: 'all' });

      act(() => {
        window.history.pushState(null, '', '/list?query=');
        window.dispatchEvent(new PopStateEvent('popstate'));
      });

      expect(result.current[0]).toEqual({ query: '' });
    });
  });
});
