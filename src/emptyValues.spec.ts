import { act, renderHook } from '@testing-library/react';

import {
  $Boolean,
  $Number,
  $NumberArray,
  $String,
  $StringArray,
  createDataTypeCtr,
} from './dataTypes';
import { DataType } from './types';
import {
  getPersistedValues as getPersistedLocalStorageValues,
  persistValues as persistToLocalStorage,
  useLocalStorageState,
} from './useLocalStorageState';
import { usePersistentState } from './usePersistentState';
import {
  getPersistedValues as getPersistedSearchParams,
  persistValues as persistSearchParams,
  useSearchParamsState,
} from './useSearchParamsState';
import { getValues, serialize } from './utils';

const roundTrip = <T>(dataType: DataType<T, unknown>, value: NonNullable<T>) =>
  dataType.deserialize(dataType.serialize(value));

// Empty values ('' and []) are values: they're stored and restored as such.
// Only a missing value gives the default (or null).
describe('empty values', () => {
  describe('$String', () => {
    it('should restore empty strings', () => {
      expect($String().deserialize('')).toBe('');
      expect($String({ defaultValue: 'guest' }).deserialize('')).toBe('');
    });

    it('should read "null" as a string', () => {
      expect($String().deserialize('null')).toBe('null');
    });

    it.each([null, undefined])('should fall back for %p', (input) => {
      expect($String().deserialize(input)).toBeNull();
      expect($String({ defaultValue: 'guest' }).deserialize(input)).toBe(
        'guest',
      );
    });
  });

  describe('$StringArray', () => {
    it.each<[string[], string]>([
      [[], '[]'],
      [[''], "['']"],
      [['a', 'b'], 'a|b'],
      [['', ''], '|'],
      [['', 'a'], '|a'],
    ])('should serialize %p as %p', (value, serialized) => {
      const dataType = $StringArray({ delimiter: '|' });

      expect(dataType.serialize(value)).toBe(serialized);
      expect(dataType.deserialize(serialized)).toEqual(value);
    });

    it.each([[['[]']], [["['']"]], [['\\']], [['\\a', 'b']], [['[', ']']]])(
      'should escape values that look like the encoding: %p',
      (value) => {
        const dataType = $StringArray({ delimiter: ',' });

        expect(roundTrip(dataType, value)).toEqual(value);
      },
    );

    it('should work with the default delimiter', () => {
      const dataType = $StringArray();

      expect(roundTrip(dataType, [])).toEqual([]);
      expect(roundTrip(dataType, [''])).toEqual(['']);
      expect(roundTrip(dataType, ['a,b', 'c'])).toEqual(['a,b', 'c']);
    });

    it("should read '' (how 1.x stored an empty array by default) as []", () => {
      expect($StringArray({ defaultValue: ['x'] }).deserialize('')).toEqual([]);
    });

    it.each([null, undefined])('should fall back for %p', (input) => {
      expect($StringArray().deserialize(input)).toBeNull();
      expect($StringArray({ defaultValue: ['x'] }).deserialize(input)).toEqual([
        'x',
      ]);
    });
  });

  describe('$NumberArray', () => {
    it('should restore empty arrays', () => {
      const dataType = $NumberArray({ defaultValue: [7] });

      expect(dataType.serialize([])).toBe('[]');
      expect(dataType.deserialize('[]')).toEqual([]);
      expect(dataType.deserialize('')).toEqual([]);
    });

    it('should keep the other behaviour', () => {
      const dataType = $NumberArray({ defaultValue: [7] });

      expect(roundTrip(dataType, [1, 2.5])).toEqual([1, 2.5]);
      expect(dataType.deserialize('1,abc')).toEqual([7]);
      expect(dataType.deserialize(null)).toEqual([7]);
    });
  });

  describe('$Number and $Boolean', () => {
    it("should fall back for '' (there is no empty number or boolean)", () => {
      expect($Number({ defaultValue: 5 }).deserialize('')).toBe(5);
      expect($Number().deserialize('')).toBeNull();
      expect($Boolean({ defaultValue: true }).deserialize('')).toBe(true);
      expect($Boolean().deserialize('')).toBeNull();
    });
  });

  describe('useLocalStorageState', () => {
    const schema = {
      query: $String({ defaultValue: 'all' }),
      tags: $StringArray({ defaultValue: ['default'] }),
      ids: $NumberArray({ defaultValue: [1] }),
    };

    beforeEach(() => {
      localStorage.clear();
    });

    it('should store and restore empty values', () => {
      const first = renderHook(() =>
        useLocalStorageState(schema, { key: 'k' }),
      );

      act(() => {
        first.result.current[1]({ query: '', tags: [], ids: [] });
      });

      expect(first.result.current[0]).toEqual({ query: '', tags: [], ids: [] });
      expect(JSON.parse(localStorage.getItem('k')!)).toEqual({
        query: '',
        tags: '[]',
        ids: '[]',
      });

      const second = renderHook(() =>
        useLocalStorageState(schema, { key: 'k' }),
      );

      expect(second.result.current[0]).toEqual({
        query: '',
        tags: [],
        ids: [],
      });
    });

    it('should use defaults for missing fields', () => {
      localStorage.setItem('k', JSON.stringify({ query: '' }));

      const { result } = renderHook(() =>
        useLocalStorageState(schema, { key: 'k' }),
      );

      expect(result.current[0]).toEqual({
        query: '',
        tags: ['default'],
        ids: [1],
      });
    });

    it('should work with the non-hook helpers', () => {
      persistToLocalStorage(
        schema,
        { query: '', tags: [''], ids: [] },
        { key: 'k' },
      );

      expect(
        getPersistedLocalStorageValues(schema, {
          key: 'k',
        }),
      ).toEqual({ query: '', tags: [''], ids: [] });
    });
  });

  describe('useSearchParamsState', () => {
    const schema = {
      query: $String({ defaultValue: 'all' }),
      tags: $StringArray({ defaultValue: ['default'], delimiter: ',' }),
    };

    beforeEach(() => {
      window.history.replaceState(null, '', '/list?utm_source=');
    });

    it('should write and restore empty values', () => {
      const first = renderHook(() => useSearchParamsState(schema));

      act(() => {
        first.result.current[1]({ query: '', tags: [] });
      });

      const params = new URLSearchParams(window.location.search);
      expect(params.get('query')).toBe('');
      expect(params.get('tags')).toBe('[]');
      // foreign empty params are kept as well
      expect(params.has('utm_source')).toBe(true);

      const second = renderHook(() => useSearchParamsState(schema));

      expect(second.result.current[0]).toEqual({ query: '', tags: [] });
    });

    it('should still support the replace option', () => {
      const replaceState = jest.spyOn(window.history, 'replaceState');
      const { result } = renderHook(() =>
        useSearchParamsState(schema, { history: 'replace' }),
      );

      act(() => {
        result.current[1]({ query: '' });
      });

      expect(replaceState).toHaveBeenCalledTimes(1);
      replaceState.mockRestore();
    });

    it('should work with the non-hook helpers', () => {
      persistSearchParams(schema, { query: '', tags: [''] });

      expect(getPersistedSearchParams(schema)).toEqual({
        query: '',
        tags: [''],
      });
    });
  });

  describe('custom data types and storages', () => {
    it('should call custom data types with the stored value', () => {
      const serializeSpy = jest.fn((value: string) => value);
      const deserializeSpy = jest.fn((value?: string | null) => value ?? null);
      const $Custom = createDataTypeCtr<string>(() => ({
        serialize: serializeSpy,
        deserialize: deserializeSpy,
      }));
      const schema = { custom: $Custom() };

      getValues(schema, { get: () => 'x' });
      serialize(schema, { custom: 'y' });

      expect(deserializeSpy).toHaveBeenCalledWith('x');
      expect(serializeSpy).toHaveBeenCalledWith('y');
    });

    it('should pass empty values from a custom storage through', () => {
      const { result } = renderHook(() =>
        usePersistentState(
          { query: $String({ defaultValue: 'all' }) },
          { get: () => '', save: () => {} },
        ),
      );

      expect(result.current[0]).toEqual({ query: '' });
    });
  });

  it('should not log any warning', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

    renderHook(() => useSearchParamsState({ query: $String() }));
    renderHook(() => useLocalStorageState({ query: $String() }, { key: 'w' }));

    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});
