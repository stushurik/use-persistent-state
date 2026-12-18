import {
  getCurrentSearchParams,
  setURLSearchParams,
  subscribeToUrl,
} from './useSearchParams';

describe('URL store', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/path?a=1');
  });

  it('should read the current search params, parsed once per query string', () => {
    const params = getCurrentSearchParams();

    expect(params.get('a')).toBe('1');
    expect(getCurrentSearchParams()).toBe(params);

    window.history.replaceState(null, '', '/path?a=2');

    expect(getCurrentSearchParams().get('a')).toBe('2');
  });

  it('should notify subscribers of writes and popstate', () => {
    const listener = jest.fn();
    const unsubscribe = subscribeToUrl(listener);

    setURLSearchParams({ a: 2 });
    window.dispatchEvent(new PopStateEvent('popstate'));

    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
  });

  it('should stop listening to popstate when the last subscriber leaves', () => {
    const addEventListener = jest.spyOn(window, 'addEventListener');
    const removeEventListener = jest.spyOn(window, 'removeEventListener');
    const first = subscribeToUrl(() => {});
    const second = subscribeToUrl(() => {});

    expect(addEventListener).toHaveBeenCalledTimes(1);

    first();
    expect(removeEventListener).not.toHaveBeenCalled();

    second();
    expect(removeEventListener).toHaveBeenCalledWith(
      'popstate',
      expect.any(Function),
    );
    jest.restoreAllMocks();
  });

  it('should not notify after unsubscribing', () => {
    const listener = jest.fn();
    subscribeToUrl(listener)();

    setURLSearchParams({ a: 3 });

    expect(listener).not.toHaveBeenCalled();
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
