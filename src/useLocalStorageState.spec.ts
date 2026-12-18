import { act, renderHook, RenderHookResult } from '@testing-library/react';

import { $Boolean, $Number, $String } from './dataTypes';
import {
  getPersistedValues as getPersistedLocalStorageValues,
  persistValues as persistToLocalStorage,
  useLocalStorageState,
} from './useLocalStorageState';

describe('useLocalStorageState', () => {
  const key = String(Math.random());
  let storage: ReturnType<typeof createMockStorage>;

  let hookResult: RenderHookResult<
    ReturnType<typeof useLocalStorageState<any>>,
    Parameters<typeof useLocalStorageState<any>>
  >;

  beforeAll(() => {
    storage = createMockStorage();

    Object.defineProperty(window, 'localStorage', {
      value: storage,
    });

    jest.useFakeTimers();
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  it('should correctly init state from local storage even if it doesnt exist yet', () => {
    const a = Math.random();
    const b = Math.random();

    hookResult = renderHook(() =>
      useLocalStorageState(
        {
          paramA: $Number({ defaultValue: a }),
          paramB: $Number({ defaultValue: b }),
        },
        { key },
      ),
    );

    expect(hookResult.result.current[0]).toEqual({
      paramA: a,
      paramB: b,
    });
  });

  describe('persistence', () => {
    const schema = {
      name: $String({ defaultValue: 'guest' }),
      count: $Number({ defaultValue: 0 }),
      enabled: $Boolean({ defaultValue: false }),
    };

    beforeEach(() => {
      storage.clear();
    });

    it('should init state from data stored under the key', () => {
      storage.setItem(
        'settings',
        JSON.stringify({ name: 'john', count: '3', enabled: 'true' }),
      );

      const { result } = renderHook(() =>
        useLocalStorageState(schema, { key: 'settings' }),
      );

      expect(result.current[0]).toEqual({
        name: 'john',
        count: 3,
        enabled: true,
      });
    });

    it('should store updates as one JSON object under the key', () => {
      const { result } = renderHook(() =>
        useLocalStorageState(schema, { key: 'settings' }),
      );

      act(() => {
        result.current[1]({ name: 'jane', count: 1 });
      });

      expect(result.current[0]).toEqual({
        name: 'jane',
        count: 1,
        enabled: false,
      });
      // `enabled` is the default, so it's left out (omitDefaults)
      expect(JSON.parse(storage.getItem('settings')!)).toEqual({
        name: 'jane',
        count: '1',
      });
    });

    it('should support functional updates', () => {
      const { result } = renderHook(() =>
        useLocalStorageState(schema, { key: 'settings' }),
      );

      act(() => {
        result.current[1]((old) => ({ ...old, count: old.count + 1 }));
        result.current[1]((old) => ({ ...old, count: old.count + 1 }));
      });

      expect(result.current[0].count).toBe(2);
      expect(JSON.parse(storage.getItem('settings')!).count).toBe('2');
    });

    it('should restore updated state after remount', () => {
      const first = renderHook(() =>
        useLocalStorageState(schema, { key: 'settings' }),
      );

      act(() => {
        first.result.current[1]({ name: 'jane', count: 5, enabled: true });
      });
      first.unmount();

      const second = renderHook(() =>
        useLocalStorageState(schema, { key: 'settings' }),
      );

      expect(second.result.current[0]).toEqual({
        name: 'jane',
        count: 5,
        enabled: true,
      });
    });

    it('should keep data of different keys apart', () => {
      const a = renderHook(() => useLocalStorageState(schema, { key: 'a' }));
      const b = renderHook(() => useLocalStorageState(schema, { key: 'b' }));

      act(() => {
        a.result.current[1]({ count: 1 });
        b.result.current[1]({ count: 2 });
      });

      expect(JSON.parse(storage.getItem('a')!).count).toBe('1');
      expect(JSON.parse(storage.getItem('b')!).count).toBe('2');
    });

    it('should use defaults for keys missing from stored data', () => {
      storage.setItem('settings', JSON.stringify({ name: 'john' }));

      const { result } = renderHook(() =>
        useLocalStorageState(schema, { key: 'settings' }),
      );

      expect(result.current[0]).toEqual({
        name: 'john',
        count: 0,
        enabled: false,
      });
    });
  });

  describe('non-hook helpers', () => {
    const schema = {
      name: $String({ defaultValue: 'guest' }),
      count: $Number({ defaultValue: 0 }),
    };

    beforeEach(() => {
      storage.clear();
    });

    it('should read defaults when nothing is stored', () => {
      expect(
        getPersistedLocalStorageValues(schema, { key: 'helpers' }),
      ).toEqual({ name: 'guest', count: 0 });
    });

    it('should write values readable by the getter and the hook', () => {
      persistToLocalStorage(
        schema,
        { name: 'john', count: 4 },
        { key: 'helpers' },
      );

      expect(
        getPersistedLocalStorageValues(schema, { key: 'helpers' }),
      ).toEqual({ name: 'john', count: 4 });

      const { result } = renderHook(() =>
        useLocalStorageState(schema, { key: 'helpers' }),
      );

      expect(result.current[0]).toEqual({ name: 'john', count: 4 });
    });
  });
});

function createMockStorage() {
  let storage: Record<string, string> = {};

  return {
    getItem: (key: string) => storage[key] || null,
    setItem: (key: string, value: string) => {
      storage[key] = value.toString();
    },
    removeItem: (key: string) => {
      delete storage[key];
    },
    clear: () => {
      storage = {};
    },
  };
}
