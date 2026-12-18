import { act, renderHook } from '@testing-library/react';

import { $Number } from './dataTypes';
import { setURLSearchParams } from './useSearchParams';
import {
  persistValues as persistSearchParams,
  useSearchParamsState,
} from './useSearchParamsState';

describe('writing search params', () => {
  const routerState = { key: 'router-key', usr: { from: 'test' } };

  beforeEach(() => {
    window.history.replaceState(routerState, '', '/page?page=1#section');
  });

  it('should keep the hash and history.state when the hook updates the URL', () => {
    const { result } = renderHook(() =>
      useSearchParamsState({ page: $Number({ defaultValue: 1 }) }),
    );

    act(() => {
      result.current[1]({ page: 2 });
    });

    expect(window.location.pathname).toBe('/page');
    expect(window.location.search).toBe('?page=2');
    expect(window.location.hash).toBe('#section');
    expect(window.history.state).toEqual(routerState);
  });

  it('should keep the hash and history.state with the replace option', () => {
    const { result } = renderHook(() =>
      useSearchParamsState(
        { page: $Number({ defaultValue: 1 }) },
        { history: 'replace' },
      ),
    );

    act(() => {
      result.current[1]({ page: 3 });
    });

    expect(window.location.search).toBe('?page=3');
    expect(window.location.hash).toBe('#section');
    expect(window.history.state).toEqual(routerState);
  });

  it('should keep the hash and history.state in persistSearchParams', () => {
    persistSearchParams({ page: $Number({ defaultValue: 1 }) }, { page: 4 });

    expect(window.location.search).toBe('?page=4');
    expect(window.location.hash).toBe('#section');
    expect(window.history.state).toEqual(routerState);
  });

  it('should not leave a trailing "?" when no params are left', () => {
    setURLSearchParams({});

    expect(window.location.href).toBe('http://localhost/page#section');
  });
});
