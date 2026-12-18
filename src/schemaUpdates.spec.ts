import { act, renderHook } from '@testing-library/react';

import { $Number, $NumberArray } from './dataTypes';
import { usePersistentState } from './usePersistentState';

const createStorage = () => {
  let saved: Record<string, string | undefined> = {};

  return {
    get: (key: string) => saved[key] ?? null,
    save: jest.fn((data: Record<string, string | undefined>) => {
      saved = data;
    }),
  };
};

describe('schema updates', () => {
  it('should use the latest default values when updating', () => {
    const storage = createStorage();

    const { result, rerender } = renderHook(
      ({ defaultPage }) =>
        usePersistentState(
          {
            page: $Number({ defaultValue: defaultPage }),
            size: $Number({ defaultValue: 10 }),
          },
          storage,
        ),
      { initialProps: { defaultPage: 1 } },
    );

    rerender({ defaultPage: 5 });

    // replace: the missing `page` gets the latest default
    act(() => {
      result.current[1]({ size: 20 }, { replace: true });
    });

    expect(result.current[0]).toEqual({ page: 5, size: 20 });
  });

  it('should serialize with the latest data types', () => {
    const storage = createStorage();

    const { result, rerender } = renderHook(
      ({ ids }) => usePersistentState({ ids }, storage),
      { initialProps: { ids: $NumberArray({ defaultValue: [] }) } },
    );

    const ids = $NumberArray({ defaultValue: [] });
    ids.serialize = (value) => value.join('|');

    rerender({ ids });

    act(() => {
      result.current[1]({ ids: [1, 2] });
    });

    expect(storage.save).toHaveBeenLastCalledWith({ ids: '1|2' });
  });

  it('should keep setState stable while the schema keys are the same', () => {
    const storage = createStorage();

    const { result, rerender } = renderHook(
      ({ defaultPage }) =>
        usePersistentState(
          { page: $Number({ defaultValue: defaultPage }) },
          storage,
        ),
      { initialProps: { defaultPage: 1 } },
    );

    const setState = result.current[1];

    rerender({ defaultPage: 2 });

    expect(result.current[1]).toBe(setState);
  });
});
