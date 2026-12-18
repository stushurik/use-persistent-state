import { act, renderHook } from '@testing-library/react';

import { setURLSearchParams, useSearchParams } from './useSearchParams';

describe('useSearchParams', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/path?a=1');
  });

  it('should read the current search params', () => {
    const { result } = renderHook(() => useSearchParams());

    expect(result.current[0].get('a')).toBe('1');
  });

  it('should update the URL and the returned params', () => {
    const { result } = renderHook(() => useSearchParams());

    act(() => {
      result.current[1]({ a: 2, b: 'x' });
    });

    expect(window.location.search).toBe('?a=2&b=x');
    expect(result.current[0].get('a')).toBe('2');
    expect(result.current[0].get('b')).toBe('x');
  });

  it('should keep the setter stable between renders', () => {
    const { result, rerender } = renderHook(() => useSearchParams());
    const setter = result.current[1];

    rerender();

    expect(result.current[1]).toBe(setter);
  });

  it('should follow popstate events', () => {
    const { result } = renderHook(() => useSearchParams());

    act(() => {
      window.history.replaceState(null, '', '/path?a=5');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(result.current[0].get('a')).toBe('5');
  });

  it('should stop listening to popstate after unmount', () => {
    const removeEventListener = jest.spyOn(window, 'removeEventListener');
    const { unmount } = renderHook(() => useSearchParams());

    unmount();

    expect(removeEventListener).toHaveBeenCalledWith(
      'popstate',
      expect.any(Function),
    );
    removeEventListener.mockRestore();
  });
});

describe('setURLSearchParams', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/path?a=1');
  });

  it('should accept a query string with or without "?"', () => {
    setURLSearchParams('b=2');
    expect(window.location.search).toBe('?b=2');

    setURLSearchParams('?c=3');
    expect(window.location.search).toBe('?c=3');
  });

  it('should accept URLSearchParams', () => {
    setURLSearchParams(new URLSearchParams({ d: '4', e: 'five' }));

    expect(window.location.search).toBe('?d=4&e=five');
  });

  it('should skip null and undefined values of an object', () => {
    setURLSearchParams({ a: null, b: undefined, c: 0, d: false, e: '' });

    expect(window.location.search).toBe('?c=0&d=false&e=');
  });

  it('should encode special characters', () => {
    setURLSearchParams({ q: 'a b&c=d' });

    expect(new URLSearchParams(window.location.search).get('q')).toBe(
      'a b&c=d',
    );
  });

  it('should keep the pathname', () => {
    setURLSearchParams({ b: 2 });

    expect(window.location.pathname).toBe('/path');
  });

  it('should push a history entry by default', () => {
    const pushState = jest.spyOn(window.history, 'pushState');
    const replaceState = jest.spyOn(window.history, 'replaceState');

    setURLSearchParams({ b: 2 });

    expect(pushState).toHaveBeenCalledTimes(1);
    expect(replaceState).not.toHaveBeenCalled();
    jest.restoreAllMocks();
  });

  it('should replace the history entry with the replace option', () => {
    const pushState = jest.spyOn(window.history, 'pushState');
    const replaceState = jest.spyOn(window.history, 'replaceState');

    setURLSearchParams({ b: 2 }, { history: 'replace' });

    expect(replaceState).toHaveBeenCalledTimes(1);
    expect(pushState).not.toHaveBeenCalled();
    jest.restoreAllMocks();
  });
});
