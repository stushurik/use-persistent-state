import { act, renderHook } from '@testing-library/react';

import { $Boolean, $Number, $String, $StringArray } from './dataTypes';
import { InferFromSchema } from './types';
import { useLocalStorageState } from './useLocalStorageState';
import { useSearchParamsState } from './useSearchParamsState';
import { serialize } from './utils';

describe('null values serialization', () => {
  it('should not serialize null values', () => {
    const schema = {
      str: $String(),
      num: $Number(),
      bool: $Boolean(),
      arr: $StringArray(),
    };

    expect(
      serialize<InferFromSchema<typeof schema>>(schema, {
        str: null,
        num: null,
        bool: null,
        arr: null,
      }),
    ).toEqual({
      str: undefined,
      num: undefined,
      bool: undefined,
      arr: undefined,
    });
  });

  it('should still serialize falsy non-null values', () => {
    const schema = { str: $String(), num: $Number(), bool: $Boolean() };

    expect(
      serialize<InferFromSchema<typeof schema>>(schema, {
        str: '',
        num: 0,
        bool: false,
      }),
    ).toEqual({ str: '', num: '0', bool: 'false' });
  });

  it('should not write null fields to the URL', () => {
    window.history.replaceState(null, '', '/');

    const { result } = renderHook(() =>
      useSearchParamsState({
        page: $Number({ defaultValue: 1 }),
        filter: $String(),
        size: $Number(),
      }),
    );

    act(() => {
      result.current[1]({ page: 2 });
    });

    expect(window.location.search).toBe('?page=2');
  });

  it('should restore null fields as null from local storage', () => {
    const key = 'null-serialization';
    const schema = { num: $Number(), bool: $Boolean(), str: $String() };

    const first = renderHook(() => useLocalStorageState(schema, { key }));

    act(() => {
      first.result.current[1]({ str: 'value' });
    });

    expect(JSON.parse(localStorage.getItem(key)!)).toEqual({ str: 'value' });

    const second = renderHook(() => useLocalStorageState(schema, { key }));

    expect(second.result.current[0]).toEqual({
      num: null,
      bool: null,
      str: 'value',
    });
  });
});
