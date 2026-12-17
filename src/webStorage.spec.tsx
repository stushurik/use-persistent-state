import { act, renderHook } from '@testing-library/react';

import { $Number, $String } from './dataTypes';
import {
  getPersistedValues as getPersistedLocalStorageValues,
  persistValues as persistToLocalStorage,
  useLocalStorageState,
} from './useLocalStorageState';
import {
  getPersistedValues as getPersistedSessionStorageValues,
  persistValues as persistToSessionStorage,
  useSessionStorageState,
} from './useSessionStorageState';

const schema = { step: $Number({ defaultValue: 1 }), name: $String() };

// Both Web Storage backends must behave the same; only the storage differs.
describe.each([
  {
    area: 'sessionStorage' as const,
    other: 'localStorage' as const,
    useHook: useSessionStorageState,
    getPersisted: getPersistedSessionStorageValues,
    persist: persistToSessionStorage,
  },
  {
    area: 'localStorage' as const,
    other: 'sessionStorage' as const,
    useHook: useLocalStorageState,
    getPersisted: getPersistedLocalStorageValues,
    persist: persistToLocalStorage,
  },
])('$area backend', ({ area, other, useHook, getPersisted, persist }) => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    jest.restoreAllMocks();
  });

  it('should read the stored state and write updates', () => {
    window[area].setItem('wizard', JSON.stringify({ step: '2', name: 'Ann' }));

    const { result } = renderHook(() => useHook(schema, { key: 'wizard' }));

    expect(result.current[0]).toEqual({ step: 2, name: 'Ann' });

    act(() => {
      result.current[1]((prev) => ({ ...prev, step: 3 }));
    });

    expect(JSON.parse(window[area].getItem('wizard')!)).toEqual({
      step: '3',
      name: 'Ann',
    });
  });

  it(`should not touch ${'the other storage'}`, () => {
    const { result } = renderHook(() => useHook(schema, { key: 'wizard' }));

    act(() => {
      result.current[1]({ step: 5 });
    });

    expect(window[other].getItem('wizard')).toBeNull();
  });

  it('should load the data of a new key', () => {
    window[area].setItem('b', JSON.stringify({ step: '9' }));

    const { result, rerender } = renderHook(
      ({ key }) => useHook(schema, { key }),
      {
        initialProps: { key: 'a' },
      },
    );

    rerender({ key: 'b' });

    expect(result.current[0]).toEqual({ step: 9, name: null });
  });

  it('should fall back to defaults for corrupted data', () => {
    window[area].setItem('wizard', '{not json');

    const { result } = renderHook(() => useHook(schema, { key: 'wizard' }));

    expect(result.current[0]).toEqual({ step: 1, name: null });
  });

  it('should keep working when the storage throws', () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    const { result } = renderHook(() => useHook(schema, { key: 'wizard' }));

    act(() => {
      result.current[1]({ step: 4 });
    });

    expect(result.current[0]).toEqual({ step: 4, name: null });
  });

  it('should support omitDefaults', () => {
    const { result } = renderHook(() =>
      useHook(schema, { key: 'wizard', omitDefaults: true }),
    );

    act(() => {
      result.current[1]({ step: 1, name: 'Bob' });
    });

    expect(JSON.parse(window[area].getItem('wizard')!)).toEqual({
      name: 'Bob',
    });
  });

  it('should read and write with the non-hook helpers', () => {
    persist(schema, { step: 7, name: null }, { key: 'wizard' });

    expect(getPersisted(schema, { key: 'wizard' })).toEqual({
      step: 7,
      name: null,
    });
    expect(window[other].getItem('wizard')).toBeNull();
  });
});
