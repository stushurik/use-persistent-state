import { act, render, renderHook } from '@testing-library/react';
import { ReactNode, StrictMode, useState } from 'react';

import { $Number } from './dataTypes';
import { usePersistentState } from './usePersistentState';
import { useSearchParamsState } from './useSearchParamsState';

const schema = { page: $Number({ defaultValue: 1 }) };

describe('setState side effects', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should not update another component during render', () => {
    // like React Router: the storage lives in a parent, and `save` sets its state
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    let setPage!: (page: number) => void;
    let parentValue: string | undefined;

    function Child({ save }: { save: (data: object) => void }) {
      const [, setState] = usePersistentState(schema, {
        get: () => null,
        save,
      });
      setPage = (page) => setState({ page });
      return null;
    }

    function Parent() {
      const [stored, setStored] = useState<Record<string, string | undefined>>(
        {},
      );
      parentValue = stored.page;
      return <Child save={(data) => setStored(data as typeof stored)} />;
    }

    render(<Parent />);
    // Two updates in one event: React computes a lone update eagerly, outside
    // render, but queues the second one and runs its updater during render.
    act(() => {
      setPage(2);
      setPage(3);
    });

    expect(parentValue).toBe('3');
    // React reports "Cannot update a component while rendering a different
    // component" through console.error
    expect(error).not.toHaveBeenCalled();
  });

  it('should save once per update in Strict Mode', () => {
    const save = jest.fn();
    const { result } = renderHook(
      () => usePersistentState(schema, { get: () => null, save }),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <StrictMode>{children}</StrictMode>
        ),
      },
    );

    // the second update is queued, and Strict Mode runs queued updaters twice
    act(() => {
      result.current[1]((prev) => ({ page: prev.page + 1 }));
      result.current[1]((prev) => ({ page: prev.page + 1 }));
    });

    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith({ page: '3' });
    expect(result.current[0]).toEqual({ page: 3 });
  });

  it('should build function updates in one event on each other', () => {
    const save = jest.fn();
    const { result } = renderHook(() =>
      usePersistentState(schema, { get: () => '3', save }),
    );

    act(() => {
      result.current[1]((prev) => ({ page: prev.page + 1 }));
      result.current[1]((prev) => ({ page: prev.page + 1 }));
    });

    expect(result.current[0]).toEqual({ page: 5 });
    expect(save).toHaveBeenLastCalledWith({ page: '5' });
  });

  it('should pass the re-read state to a function update after an external change', () => {
    window.history.replaceState(null, '', '/list?page=3');

    const { result } = renderHook(() => useSearchParamsState(schema));

    act(() => {
      window.history.pushState(null, '', '/list?page=7');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    act(() => {
      result.current[1]((prev) => ({ page: prev.page + 1 }));
    });

    expect(result.current[0]).toEqual({ page: 8 });
    expect(new URLSearchParams(window.location.search).get('page')).toBe('8');
  });
});
