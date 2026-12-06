import { act, renderHook } from '@testing-library/react';

import { $Boolean, $Number, $String } from './dataTypes';
import { useSearchParamsState } from './useSearchParamsState';

describe('useSearchParamsState empty values', () => {
  it('should drop empty values and keep falsy non-empty ones', () => {
    window.history.replaceState(null, '', '/list?utm_source=mail&query=shoes');

    const { result } = renderHook(() =>
      useSearchParamsState({
        query: $String({ defaultValue: '' }),
        page: $Number({ defaultValue: 1 }),
        archived: $Boolean({ defaultValue: true }),
      }),
    );

    act(() => {
      result.current[1]({ query: '', page: 0, archived: false });
    });

    expect(window.location.search).toBe(
      '?utm_source=mail&page=0&archived=false',
    );
  });
});
