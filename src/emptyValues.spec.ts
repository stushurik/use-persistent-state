import { act, renderHook } from '@testing-library/react';

import {
  $Boolean,
  $Number,
  $NumberArray,
  $String,
  $StringArray,
  createDataTypeCtr,
} from './dataTypes';
import { DataTypeContext } from './emptyValues';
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

const preserve: DataTypeContext = { emptyValues: 'preserve' };
const legacy: DataTypeContext = { emptyValues: 'legacy' };

const roundTrip = <T>(dataType: DataType<T, unknown>, value: NonNullable<T>) =>
  dataType.deserialize(dataType.serialize(value, preserve), preserve);

describe("emptyValues: 'preserve'", () => {
  describe('$String', () => {
    it('should restore empty strings', () => {
      expect($String().deserialize('', preserve)).toBe('');
      expect($String({ defaultValue: 'guest' }).deserialize('', preserve)).toBe(
        '',
      );
    });

    it('should read "null" as a string', () => {
      expect($String().deserialize('null', preserve)).toBe('null');
    });

    it.each([null, undefined])('should fall back for %p', (input) => {
      expect($String().deserialize(input, preserve)).toBeNull();
      expect(
        $String({ defaultValue: 'guest' }).deserialize(input, preserve),
      ).toBe('guest');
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

      expect(dataType.serialize(value, preserve)).toBe(serialized);
      expect(dataType.deserialize(serialized, preserve)).toEqual(value);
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

    it("should read '' (an empty array written by the legacy mode) as []", () => {
      expect(
        $StringArray({ defaultValue: ['x'] }).deserialize('', preserve),
      ).toEqual([]);
    });

    it.each([null, undefined])('should fall back for %p', (input) => {
      expect($StringArray().deserialize(input, preserve)).toBeNull();
      expect(
        $StringArray({ defaultValue: ['x'] }).deserialize(input, preserve),
      ).toEqual(['x']);
    });
  });

  describe('$NumberArray', () => {
    it('should restore empty arrays', () => {
      const dataType = $NumberArray({ defaultValue: [7] });

      expect(dataType.serialize([], preserve)).toBe('[]');
      expect(dataType.deserialize('[]', preserve)).toEqual([]);
      expect(dataType.deserialize('', preserve)).toEqual([]);
    });

    it('should keep the other behaviour', () => {
      const dataType = $NumberArray({ defaultValue: [7] });

      expect(roundTrip(dataType, [1, 2.5])).toEqual([1, 2.5]);
      expect(dataType.deserialize('1,abc', preserve)).toEqual([7]);
      expect(dataType.deserialize(null, preserve)).toEqual([7]);
    });
  });

  describe('$Number and $Boolean', () => {
    it("should fall back for '' (there is no empty number or boolean)", () => {
      expect($Number({ defaultValue: 5 }).deserialize('', preserve)).toBe(5);
      expect($Number().deserialize('', preserve)).toBeNull();
      expect($Boolean({ defaultValue: true }).deserialize('', preserve)).toBe(
        true,
      );
      expect($Boolean().deserialize('', preserve)).toBeNull();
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
        useLocalStorageState(schema, { key: 'k', emptyValues: 'preserve' }),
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
        useLocalStorageState(schema, { key: 'k', emptyValues: 'preserve' }),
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
        useLocalStorageState(schema, { key: 'k', emptyValues: 'preserve' }),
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
        { key: 'k', emptyValues: 'preserve' },
      );

      expect(
        getPersistedLocalStorageValues(schema, {
          key: 'k',
          emptyValues: 'preserve',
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
      const first = renderHook(() =>
        useSearchParamsState(schema, { emptyValues: 'preserve' }),
      );

      act(() => {
        first.result.current[1]({ query: '', tags: [] });
      });

      const params = new URLSearchParams(window.location.search);
      expect(params.get('query')).toBe('');
      expect(params.get('tags')).toBe('[]');
      // foreign empty params are kept as well
      expect(params.has('utm_source')).toBe(true);

      const second = renderHook(() =>
        useSearchParamsState(schema, { emptyValues: 'preserve' }),
      );

      expect(second.result.current[0]).toEqual({ query: '', tags: [] });
    });

    it('should still support the replace option', () => {
      const replaceState = jest.spyOn(window.history, 'replaceState');
      const { result } = renderHook(() =>
        useSearchParamsState(schema, {
          emptyValues: 'preserve',
          replace: true,
        }),
      );

      act(() => {
        result.current[1]({ query: '' });
      });

      expect(replaceState).toHaveBeenCalledTimes(1);
      replaceState.mockRestore();
    });

    it('should work with the non-hook helpers', () => {
      persistSearchParams(
        schema,
        { query: '', tags: [''] },
        { emptyValues: 'preserve' },
      );

      expect(
        getPersistedSearchParams(schema, { emptyValues: 'preserve' }),
      ).toEqual({ query: '', tags: [''] });
    });
  });

  describe('custom data types and storages', () => {
    it('should pass the context to custom data types', () => {
      const serializeSpy = jest.fn((value: string) => value);
      const deserializeSpy = jest.fn((value?: string | null) => value ?? null);
      const $Custom = createDataTypeCtr<string>(() => ({
        serialize: serializeSpy,
        deserialize: deserializeSpy,
      }));
      const schema = { custom: $Custom() };

      getValues(schema, { get: () => 'x' }, { emptyValues: 'preserve' });
      serialize(schema, { custom: 'y' }, { emptyValues: 'preserve' });

      expect(deserializeSpy).toHaveBeenCalledWith('x', preserve);
      expect(serializeSpy).toHaveBeenCalledWith('y', preserve);
    });

    it('should pass empty values from a custom storage through', () => {
      const { result } = renderHook(() =>
        usePersistentState(
          { query: $String({ defaultValue: 'all' }) },
          { get: () => '', save: () => {} },
          { emptyValues: 'preserve' },
        ),
      );

      expect(result.current[0]).toEqual({ query: '' });
    });
  });
});

describe("emptyValues: 'legacy' (default)", () => {
  it('should keep treating empty values as missing in data types', () => {
    expect($String({ defaultValue: 'guest' }).deserialize('', legacy)).toBe(
      'guest',
    );
    expect($String().deserialize('null', legacy)).toBeNull();
    expect($String().deserialize('null')).toBeNull();
    expect($StringArray().serialize([], legacy)).toBe('');
    expect(
      $StringArray({ defaultValue: ['x'] }).deserialize('', legacy),
    ).toEqual(['x']);
    expect($NumberArray().serialize([], legacy)).toBe('');
    expect($NumberArray({ defaultValue: [7] }).deserialize('', legacy)).toEqual(
      [7],
    );
  });

  it('should keep dropping empty values from the URL', () => {
    window.history.replaceState(null, '', '/list');

    const { result } = renderHook(() =>
      useSearchParamsState({ query: $String({ defaultValue: 'all' }) }),
    );

    act(() => {
      result.current[1]({ query: '' });
    });

    expect(window.location.search).toBe('');
  });

  it('should keep restoring empty values as defaults from local storage', () => {
    localStorage.clear();
    const schema = { query: $String({ defaultValue: 'all' }) };

    const first = renderHook(() => useLocalStorageState(schema, { key: 'k' }));

    act(() => {
      first.result.current[1]({ query: '' });
    });

    const second = renderHook(() => useLocalStorageState(schema, { key: 'k' }));

    expect(second.result.current[0]).toEqual({ query: 'all' });
  });
});

describe('legacy mode deprecation warning', () => {
  const ENV = process.env;

  afterEach(() => {
    process.env = ENV;
    jest.restoreAllMocks();
  });

  const loadIsolated = () => {
    let module: typeof import('./emptyValues') | undefined;

    jest.isolateModules(() => {
      // a synchronous fresh copy of the module (its "warned once" flag is
      // module state); isolateModules needs require(), not import
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      module = require('./emptyValues');
    });

    return module!;
  };

  it('should warn once when the legacy mode is used', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { resolveEmptyValues } = loadIsolated();

    expect(resolveEmptyValues()).toBe('legacy');
    expect(resolveEmptyValues('legacy')).toBe('legacy');
    expect(resolveEmptyValues()).toBe('legacy');

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain("emptyValues: 'preserve'");
  });

  it('should not warn in the preserve mode', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { resolveEmptyValues } = loadIsolated();

    expect(resolveEmptyValues('preserve')).toBe('preserve');

    expect(warn).not.toHaveBeenCalled();
  });

  it('should not warn in production', () => {
    process.env = { ...ENV, NODE_ENV: 'production' };
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { resolveEmptyValues } = loadIsolated();

    resolveEmptyValues();

    expect(warn).not.toHaveBeenCalled();
  });
});
