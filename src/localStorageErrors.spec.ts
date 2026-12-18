import { act, renderHook } from '@testing-library/react';

import { $Number, $String } from './dataTypes';
import {
  getPersistedValues as getPersistedLocalStorageValues,
  persistValues as persistToLocalStorage,
  useLocalStorageState,
} from './useLocalStorageState';
import { resetUnsavedWebStorageValues } from './webStorage';

const schema = {
  count: $Number({ defaultValue: 1 }),
  name: $String({ defaultValue: 'guest' }),
};
const defaults = { count: 1, name: 'guest' };
const key = 'local-storage-errors';

const throwSecurityError = () => {
  throw new DOMException('The operation is insecure.', 'SecurityError');
};

describe('localStorage failures', () => {
  beforeEach(() => {
    localStorage.clear();
    // values kept in memory after a failed write live for the page's lifetime
    resetUnsavedWebStorageValues();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe.each([
    ['invalid JSON', '{oops'],
    ['JSON null', 'null'],
    ['a JSON number', '42'],
    ['a JSON array', '["a"]'],
  ])('when the stored value is %s', (_, storedValue) => {
    beforeEach(() => {
      localStorage.setItem(key, storedValue);
    });

    it('should init the hook with defaults', () => {
      const { result } = renderHook(() =>
        useLocalStorageState(schema, { key }),
      );

      expect(result.current[0]).toEqual(defaults);
    });

    it('should overwrite the value on the next update', () => {
      const { result } = renderHook(() =>
        useLocalStorageState(schema, { key }),
      );

      act(() => {
        result.current[1]({ count: 2 });
      });

      expect(result.current[0]).toEqual({ count: 2, name: 'guest' });
      // `name` is the default, so it's left out (omitDefaults)
      expect(JSON.parse(localStorage.getItem(key)!)).toEqual({ count: '2' });
    });

    it('should return defaults from getPersistedLocalStorageValues', () => {
      expect(getPersistedLocalStorageValues(schema, { key })).toEqual(defaults);
    });
  });

  describe('when localStorage is unavailable', () => {
    beforeEach(() => {
      jest
        .spyOn(Storage.prototype, 'getItem')
        .mockImplementation(throwSecurityError);
      jest
        .spyOn(Storage.prototype, 'setItem')
        .mockImplementation(throwSecurityError);
    });

    it('should init with defaults and keep updating in-memory state', () => {
      const { result } = renderHook(() =>
        useLocalStorageState(schema, { key }),
      );

      expect(result.current[0]).toEqual(defaults);

      act(() => {
        result.current[1]({ name: 'john' });
      });

      expect(result.current[0]).toEqual({ count: 1, name: 'john' });
    });

    it('should not throw from the non-hook helpers', () => {
      expect(getPersistedLocalStorageValues(schema, { key })).toEqual(defaults);
      expect(() =>
        persistToLocalStorage(schema, defaults, { key }),
      ).not.toThrow();
    });
  });

  it('should keep in-memory state when the quota is exceeded', () => {
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });

    const { result } = renderHook(() => useLocalStorageState(schema, { key }));

    act(() => {
      result.current[1]({ count: 5 });
    });

    expect(result.current[0]).toEqual({ count: 5, name: 'guest' });
  });

  it('should share the in-memory value between hooks and helpers', () => {
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });

    const first = renderHook(() => useLocalStorageState(schema, { key }));
    const second = renderHook(() => useLocalStorageState(schema, { key }));

    act(() => {
      first.result.current[1]({ count: 7 });
    });

    expect(second.result.current[0]).toEqual({ count: 7, name: 'guest' });
    expect(getPersistedLocalStorageValues(schema, { key })).toEqual({
      count: 7,
      name: 'guest',
    });
  });

  it('should write to the storage again once it works', () => {
    const setItem = jest
      .spyOn(Storage.prototype, 'setItem')
      .mockImplementationOnce(() => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      });

    persistToLocalStorage(schema, { count: 2 }, { key });
    persistToLocalStorage(schema, { name: 'ann' }, { key });

    expect(setItem).toHaveBeenCalledTimes(2);
    expect(JSON.parse(localStorage.getItem(key)!)).toEqual({
      count: '2',
      name: 'ann',
    });
  });
});
