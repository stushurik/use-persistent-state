import { act, renderHook } from '@testing-library/react';
import { StrictMode, ReactNode } from 'react';

import { $Number, $String } from './dataTypes';
import {
  getPersistedValues as getPersistedLocalStorageValues,
  persistValues as persistToLocalStorage,
  useLocalStorageState,
} from './useLocalStorageState';
import {
  persistValues as persistToSessionStorage,
  useSessionStorageState,
} from './useSessionStorageState';

// v2 renamed `search` to `query`
const schema = { query: $String(), page: $Number({ defaultValue: 1 }) };
const stored = (key = 'filters') => JSON.parse(localStorage.getItem(key)!);
const store = (value: unknown, key = 'filters') =>
  localStorage.setItem(key, JSON.stringify(value));

describe('storage versioning', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('should keep the format unchanged without a version', () => {
    store({ query: 'a', page: '2' });

    const { result } = renderHook(() =>
      useLocalStorageState(schema, { key: 'filters' }),
    );

    expect(result.current[0]).toEqual({ query: 'a', page: 2 });

    act(() => result.current[1]({ query: 'b', page: 3 }));

    expect(stored()).toEqual({ query: 'b', page: '3' });
  });

  it('should store the version next to the data', () => {
    const { result } = renderHook(() =>
      useLocalStorageState(schema, { key: 'filters', version: 2 }),
    );

    act(() => result.current[1]({ query: 'b', page: 3 }));

    expect(stored()).toEqual({ __v: 2, query: 'b', page: '3' });
    expect(
      getPersistedLocalStorageValues(schema, { key: 'filters', version: 2 }),
    ).toEqual({ query: 'b', page: 3 });
  });

  it('should migrate unversioned data as version 0 and write it back once', () => {
    store({ search: 'shoes', page: '4' });
    const migrate = jest.fn(
      ({ search, ...rest }: Record<string, string | undefined>, from: number) =>
        from < 2 ? { ...rest, query: search } : rest,
    );

    const { result } = renderHook(() =>
      useLocalStorageState(schema, { key: 'filters', version: 2, migrate }),
    );

    expect(result.current[0]).toEqual({ query: 'shoes', page: 4 });
    expect(migrate).toHaveBeenCalledTimes(1);
    expect(migrate).toHaveBeenCalledWith({ search: 'shoes', page: '4' }, 0);
    expect(stored()).toEqual({ __v: 2, query: 'shoes', page: '4' });

    // the migrated data is current now: no second migration
    renderHook(() =>
      useLocalStorageState(schema, { key: 'filters', version: 2, migrate }),
    );
    expect(migrate).toHaveBeenCalledTimes(1);
  });

  it('should pass the stored version to migrate', () => {
    store({ __v: 1, search: 'x' });
    const migrate = jest.fn(() => ({ query: 'y' }));

    getPersistedLocalStorageValues(schema, {
      key: 'filters',
      version: 3,
      migrate,
    });

    expect(migrate).toHaveBeenCalledWith({ search: 'x' }, 1);
    expect(stored()).toEqual({ __v: 3, query: 'y' });
  });

  it('should migrate once in Strict Mode', () => {
    store({ search: 'x' });
    const migrate = jest.fn(() => ({ query: 'y' }));

    const { result } = renderHook(
      () =>
        useLocalStorageState(schema, { key: 'filters', version: 1, migrate }),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <StrictMode>{children}</StrictMode>
        ),
      },
    );

    expect(result.current[0]).toEqual({ query: 'y', page: 1 });
    expect(migrate).toHaveBeenCalledTimes(1);
  });

  it('should use the defaults for another version without migrate', () => {
    store({ __v: 1, query: 'old', page: '9' });

    const { result } = renderHook(() =>
      useLocalStorageState(schema, { key: 'filters', version: 2 }),
    );

    expect(result.current[0]).toEqual({ query: null, page: 1 });
    // nothing is written until the state is set
    expect(stored()).toEqual({ __v: 1, query: 'old', page: '9' });
  });

  it('should use the defaults when migrate throws', () => {
    store({ search: 'x' });

    const { result } = renderHook(() =>
      useLocalStorageState(schema, {
        key: 'filters',
        version: 1,
        migrate: () => {
          throw new Error('cannot migrate');
        },
      }),
    );

    expect(result.current[0]).toEqual({ query: null, page: 1 });
  });

  it.each([['2'], [null], [{}], [Number.NaN]])(
    'should use the defaults for a corrupted version %p',
    (version) => {
      // NaN is written as null by JSON.stringify
      store({ __v: version, query: 'x' });
      const migrate = jest.fn(() => ({ query: 'migrated' }));

      expect(
        getPersistedLocalStorageValues(schema, {
          key: 'filters',
          version: 2,
          migrate,
        }),
      ).toEqual({ query: null, page: 1 });
      expect(migrate).not.toHaveBeenCalled();
    },
  );

  it('should version the non-hook writers', () => {
    persistToLocalStorage(
      schema,
      { query: 'a', page: 1 },
      { key: 'filters', version: 5 },
    );
    persistToSessionStorage(
      schema,
      { query: 'b', page: 2 },
      { key: 'filters', version: 5 },
    );

    // page 1 is the default, so it's left out (omitDefaults)
    expect(stored()).toEqual({ __v: 5, query: 'a' });
    expect(JSON.parse(sessionStorage.getItem('filters')!)).toEqual({
      __v: 5,
      query: 'b',
      page: '2',
    });
  });

  it('should support versioning in useSessionStorageState', () => {
    sessionStorage.setItem('wizard', JSON.stringify({ step: '2' }));
    const wizard = { stage: $Number({ defaultValue: 1 }) };

    const { result } = renderHook(() =>
      useSessionStorageState(wizard, {
        key: 'wizard',
        version: 1,
        migrate: ({ step }) => ({ stage: step }),
      }),
    );

    expect(result.current[0]).toEqual({ stage: 2 });
    expect(JSON.parse(sessionStorage.getItem('wizard')!)).toEqual({
      __v: 1,
      stage: '2',
    });
  });
});
