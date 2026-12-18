import { act, render, renderHook } from '@testing-library/react';

import { $Number, $NumberArray, $String, $StringArray } from './dataTypes';
import {
  getPersistedValues as getPersistedLocalStorageValues,
  persistValues as persistToLocalStorage,
  useLocalStorageState,
} from './useLocalStorageState';
import { usePersistentState } from './usePersistentState';
import {
  persistValues as persistSearchParams,
  useSearchParamsState,
} from './useSearchParamsState';
import { serialize } from './utils';

const schema = {
  page: $Number({ defaultValue: 1 }),
  query: $String({ defaultValue: 'all' }),
  tags: $StringArray({ defaultValue: [], delimiter: ',' }),
  ids: $NumberArray({ defaultValue: [1, 2] }),
  note: $String(),
};

const search = () =>
  Object.fromEntries(new URLSearchParams(window.location.search));

describe('omitDefaults', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/list');
    localStorage.clear();
  });

  describe('serialize', () => {
    it('should leave out fields equal to their default', () => {
      expect(
        serialize(
          schema,
          { page: 1, query: 'all', tags: [], ids: [1, 2], note: null },
          { omitDefaults: true },
        ),
      ).toEqual({
        page: undefined,
        query: undefined,
        tags: undefined,
        ids: undefined,
        note: undefined,
      });
    });

    it('should keep fields that differ from their default', () => {
      expect(
        serialize(
          schema,
          { page: 2, query: '', tags: ['a'], ids: [2, 1], note: 'x' },
          { omitDefaults: true },
        ),
      ).toEqual({ page: '2', query: '', tags: 'a', ids: '2,1', note: 'x' });
    });

    it('should be on by default', () => {
      expect(
        serialize(schema, {
          page: 1,
          query: 'all',
          tags: [],
          ids: [1, 2],
          note: null,
        }),
      ).toEqual({
        page: undefined,
        query: undefined,
        tags: undefined,
        ids: undefined,
        note: undefined,
      });
    });

    it('should write defaults with omitDefaults: false', () => {
      expect(
        serialize(
          schema,
          {
            page: 1,
            query: 'all',
            tags: [],
            ids: [1, 2],
            note: null,
          },
          { omitDefaults: false },
        ),
      ).toEqual({
        page: '1',
        query: 'all',
        tags: '[]',
        ids: '1,2',
        note: undefined,
      });
    });

    it("should treat '' as a value for a field without a default", () => {
      expect(
        serialize({ note: $String() }, { note: '' }, { omitDefaults: true }),
      ).toEqual({ note: '' });
    });
  });

  describe('useSearchParamsState', () => {
    it('should leave defaults out without the option (the default)', () => {
      const { result } = renderHook(() => useSearchParamsState(schema));

      act(() => {
        result.current[1]((prev) => ({ ...prev, page: 1, query: 'shoes' }));
      });

      expect(search()).toEqual({ query: 'shoes' });
    });

    it('should write defaults with omitDefaults: false', () => {
      const { result } = renderHook(() =>
        useSearchParamsState(schema, { omitDefaults: false }),
      );

      act(() => {
        result.current[1]((prev) => ({ ...prev, query: 'shoes' }));
      });

      expect(search()).toEqual({
        page: '1',
        query: 'shoes',
        tags: '[]',
        ids: '1,2',
      });
    });

    it('should remove a param when it is set back to its default', () => {
      window.history.replaceState(null, '', '/list?page=3&utm_source=mail');

      const { result } = renderHook(() =>
        useSearchParamsState(schema, { omitDefaults: true }),
      );

      act(() => {
        result.current[1]((prev) => ({ ...prev, page: 1 }));
      });

      expect(search()).toEqual({ utm_source: 'mail' });
      expect(result.current[0].page).toBe(1);

      act(() => {
        result.current[1]((prev) => ({ ...prev, page: 2, query: '' }));
      });

      expect(search()).toEqual({ utm_source: 'mail', page: '2', query: '' });
    });

    it('should read the same state back after a reload', () => {
      const first = renderHook(() =>
        useSearchParamsState(schema, { omitDefaults: true }),
      );

      act(() => {
        first.result.current[1]((prev) => ({ ...prev, tags: ['a'] }));
      });

      const state = first.result.current[0];
      const second = renderHook(() =>
        useSearchParamsState(schema, { omitDefaults: true }),
      );

      expect(window.location.search).toBe('?tags=a');
      expect(second.result.current[0]).toEqual(state);
    });

    it('should not re-read its own write of a default value', () => {
      window.history.replaceState(null, '', '/list?page=3');
      const states: unknown[] = [];
      const schemaPage = { page: $Number({ defaultValue: 1 }) };
      let setState!: (update: { page: number }) => void;

      function Component() {
        const [state, set] = useSearchParamsState(schemaPage, {
          omitDefaults: true,
        });
        setState = set;
        states.push(state);
        return null;
      }

      render(<Component />);
      const start = states.length;

      act(() => setState({ page: 1 }));

      expect(states.length - start).toBe(1);
      expect(window.location.search).toBe('');
    });

    it('should support it in persistSearchParams', () => {
      persistSearchParams(
        schema,
        { page: 1, query: 'shoes', tags: [], ids: [1, 2], note: null },
        { omitDefaults: true },
      );

      expect(search()).toEqual({ query: 'shoes' });
    });
  });

  describe('useLocalStorageState', () => {
    it('should write defaults with omitDefaults: false', () => {
      persistToLocalStorage(
        schema,
        { page: 1, query: 'all', tags: [], ids: [1, 2], note: null },
        { key: 'filters', omitDefaults: false },
      );

      expect(JSON.parse(localStorage.getItem('filters')!)).toEqual({
        page: '1',
        query: 'all',
        tags: '[]',
        ids: '1,2',
      });
    });

    it('should leave default fields out of the stored object', () => {
      const { result } = renderHook(() =>
        useLocalStorageState(schema, { key: 'filters', omitDefaults: true }),
      );

      act(() => {
        result.current[1]((prev) => ({ ...prev, page: 4 }));
      });

      expect(JSON.parse(localStorage.getItem('filters')!)).toEqual({
        page: '4',
      });
      expect(
        getPersistedLocalStorageValues(schema, { key: 'filters' }),
      ).toEqual(result.current[0]);
    });

    it('should support it in persistToLocalStorage', () => {
      persistToLocalStorage(
        schema,
        { page: 1, query: 'all', tags: ['x'], ids: [1, 2], note: null },
        { key: 'filters', omitDefaults: true },
      );

      expect(JSON.parse(localStorage.getItem('filters')!)).toEqual({
        tags: 'x',
      });
    });
  });

  describe('usePersistentState', () => {
    it('should pass the omitted fields to the storage as undefined', () => {
      const save = jest.fn();
      const { result } = renderHook(() =>
        usePersistentState(
          { page: $Number({ defaultValue: 1 }) },
          { get: () => '5', save },
          { omitDefaults: true },
        ),
      );

      act(() => {
        result.current[1]({ page: 1 });
      });

      expect(save).toHaveBeenCalledWith({ page: undefined });
    });
  });
});
