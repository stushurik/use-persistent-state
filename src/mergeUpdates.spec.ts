import { act, renderHook } from '@testing-library/react';

import { $Number, $String } from './dataTypes';
import {
  persistValues as persistToLocalStorage,
  useLocalStorageState,
} from './useLocalStorageState';
import { persistValues as persistSearchParams } from './useSearchParamsState';
import { persistValues as persistToSessionStorage } from './useSessionStorageState';

const schema = {
  page: $Number({ defaultValue: 1 }),
  query: $String(),
  sort: $String({ defaultValue: 'newest' }),
};

const search = () =>
  Object.fromEntries(new URLSearchParams(window.location.search));
const stored = (area: Storage = localStorage) =>
  JSON.parse(area.getItem('filters')!);

describe('merging updates (#48)', () => {
  beforeEach(() => {
    window.history.replaceState(
      null,
      '',
      '/list?utm_source=mail&page=3&query=shoes&sort=price',
    );
    localStorage.clear();
    sessionStorage.clear();
  });

  describe('persistSearchParams', () => {
    it('should change only the fields in the update', () => {
      persistSearchParams(schema, { page: 4 });

      expect(search()).toEqual({
        utm_source: 'mail',
        page: '4',
        query: 'shoes',
        sort: 'price',
      });
    });

    it('should keep a field set to undefined and clear one set to null', () => {
      persistSearchParams(schema, { page: undefined, query: null });

      expect(search()).toEqual({
        utm_source: 'mail',
        page: '3',
        sort: 'price',
      });
    });

    it('should remove a field set to its default', () => {
      persistSearchParams(schema, { sort: 'newest' });

      expect(search()).toEqual({
        utm_source: 'mail',
        page: '3',
        query: 'shoes',
      });
    });

    it('should reset the schema fields with replace, keeping other params', () => {
      persistSearchParams(schema, { page: 2 }, { replace: true });

      expect(search()).toEqual({ utm_source: 'mail', page: '2' });
    });

    it("should combine replace with history: 'replace'", () => {
      const replaceState = jest.spyOn(window.history, 'replaceState');

      persistSearchParams(
        schema,
        { query: 'hats' },
        { replace: true, history: 'replace' },
      );

      expect(replaceState).toHaveBeenCalledTimes(1);
      expect(search()).toEqual({ utm_source: 'mail', query: 'hats' });
      replaceState.mockRestore();
    });
  });

  describe.each([
    {
      name: 'persistToLocalStorage',
      area: localStorage,
      persist: persistToLocalStorage,
    },
    {
      name: 'persistToSessionStorage',
      area: sessionStorage,
      persist: persistToSessionStorage,
    },
  ])('$name', ({ area, persist }) => {
    beforeEach(() => {
      area.setItem(
        'filters',
        JSON.stringify({ page: '3', query: 'shoes', removedField: 'x' }),
      );
    });

    it('should merge into the stored schema fields and drop the others', () => {
      persist(schema, { sort: 'price' }, { key: 'filters' });

      expect(stored(area)).toEqual({
        page: '3',
        query: 'shoes',
        sort: 'price',
      });
    });

    it('should clear a field set to null', () => {
      persist(schema, { query: null }, { key: 'filters' });

      expect(stored(area)).toEqual({ page: '3' });
    });

    it('should replace the stored object with replace', () => {
      persist(schema, { sort: 'price' }, { key: 'filters', replace: true });

      expect(stored(area)).toEqual({ sort: 'price' });
    });

    it('should write when nothing is stored', () => {
      area.clear();

      persist(schema, { page: 2 }, { key: 'filters' });

      expect(stored(area)).toEqual({ page: '2' });
    });

    it('should merge into migrated data and keep the version', () => {
      persist(
        schema,
        { sort: 'price' },
        {
          key: 'filters',
          version: 2,
          migrate: ({ query, ...fields }) => ({
            ...fields,
            query: `${query}!`,
          }),
        },
      );

      expect(stored(area)).toEqual({
        __v: 2,
        page: '3',
        query: 'shoes!',
        sort: 'price',
      });
    });
  });

  describe('useLocalStorageState', () => {
    it('should merge function updates and replace with the option', () => {
      localStorage.setItem(
        'filters',
        JSON.stringify({ page: '3', query: 'shoes' }),
      );
      const { result } = renderHook(() =>
        useLocalStorageState(schema, { key: 'filters' }),
      );

      act(() => {
        result.current[1]((prev) => ({ page: prev.page + 1 }));
      });

      expect(result.current[0]).toEqual({
        page: 4,
        query: 'shoes',
        sort: 'newest',
      });
      expect(stored()).toEqual({ page: '4', query: 'shoes' });

      act(() => {
        result.current[1]((prev) => ({ page: prev.page + 1 }), {
          replace: true,
        });
      });

      expect(result.current[0]).toEqual({
        page: 5,
        query: null,
        sort: 'newest',
      });
      expect(stored()).toEqual({ page: '5' });
    });
  });
});
