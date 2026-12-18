import { act, renderHook } from '@testing-library/react';

import { $Boolean, $Number, $String } from './dataTypes';
import { useSearchParamsState } from './useSearchParamsState';

describe('useSearchParamsState empty values', () => {
  it('should keep empty and falsy values in the URL', () => {
    window.history.replaceState(null, '', '/list?utm_source=mail&query=shoes');

    const { result } = renderHook(() =>
      useSearchParamsState({
        // defaults that differ from the values below, so that they're written
        query: $String({ defaultValue: 'all' }),
        page: $Number({ defaultValue: 1 }),
        archived: $Boolean({ defaultValue: true }),
      }),
    );

    act(() => {
      result.current[1]({ query: '', page: 0, archived: false });
    });

    expect(window.location.search).toBe(
      '?utm_source=mail&query=&page=0&archived=false',
    );
  });
});
