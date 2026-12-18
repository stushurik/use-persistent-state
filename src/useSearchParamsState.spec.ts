import { act, renderHook } from '@testing-library/react';

import { $Boolean, $Number, $StringArray, $String } from './dataTypes';
import {
  getPersistedValues as getPersistedSearchParams,
  persistValues as persistSearchParams,
  useSearchParamsState,
} from './useSearchParamsState';

const schema = {
  page: $Number({ defaultValue: 1 }),
  query: $String({ defaultValue: '' }),
  archived: $Boolean({ defaultValue: false }),
  tags: $StringArray({ defaultValue: [], delimiter: ',' }),
};

describe('useSearchParamsState', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/list');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should use defaults when the URL has no params', () => {
    const { result } = renderHook(() => useSearchParamsState(schema));

    expect(result.current[0]).toEqual({
      page: 1,
      query: '',
      archived: false,
      tags: [],
    });
  });

  it('should init state from the URL', () => {
    window.history.replaceState(
      null,
      '',
      '/list?page=3&query=shoes&archived=true&tags=a,b',
    );

    const { result } = renderHook(() => useSearchParamsState(schema));

    expect(result.current[0]).toEqual({
      page: 3,
      query: 'shoes',
      archived: true,
      tags: ['a', 'b'],
    });
  });

  it('should write updates to the URL', () => {
    const { result } = renderHook(() => useSearchParamsState(schema));

    act(() => {
      result.current[1]({ page: 2, query: 'hats', tags: ['x', 'y'] });
    });

    expect(result.current[0]).toEqual({
      page: 2,
      query: 'hats',
      archived: false,
      tags: ['x', 'y'],
    });

    const params = new URLSearchParams(window.location.search);
    expect(params.get('page')).toBe('2');
    expect(params.get('query')).toBe('hats');
    // the default, left out (omitDefaults)
    expect(params.has('archived')).toBe(false);
    expect(params.get('tags')).toBe('x,y');
  });

  it('should support functional updates', () => {
    window.history.replaceState(null, '', '/list?page=4');

    const { result } = renderHook(() => useSearchParamsState(schema));

    act(() => {
      result.current[1]((old) => ({ page: old.page + 1 }));
    });

    expect(result.current[0].page).toBe(5);
    expect(new URLSearchParams(window.location.search).get('page')).toBe('5');
  });

  it('should keep fields missing from the update', () => {
    window.history.replaceState(null, '', '/list?page=4&query=shoes');

    const { result } = renderHook(() => useSearchParamsState(schema));

    act(() => {
      result.current[1]({ page: 5 });
    });

    expect(result.current[0]).toEqual({
      page: 5,
      query: 'shoes',
      archived: false,
      tags: [],
    });
    expect(window.location.search).toBe('?page=5&query=shoes');
  });

  it('should reset fields missing from the update with replace', () => {
    window.history.replaceState(null, '', '/list?page=4&query=shoes');

    const { result } = renderHook(() => useSearchParamsState(schema));

    act(() => {
      result.current[1]({ page: 5 }, { replace: true });
    });

    expect(result.current[0]).toEqual({
      page: 5,
      query: '',
      archived: false,
      tags: [],
    });
    // the reset field equals its default, so it's removed (omitDefaults)
    expect(new URLSearchParams(window.location.search).has('query')).toBe(
      false,
    );
  });

  it('should keep URL params that are not in the schema', () => {
    window.history.replaceState(null, '', '/list?utm_source=mail&page=1');

    const { result } = renderHook(() => useSearchParamsState(schema));

    act(() => {
      result.current[1]({ page: 2 });
    });

    const params = new URLSearchParams(window.location.search);
    expect(params.get('utm_source')).toBe('mail');
    expect(params.get('page')).toBe('2');
  });

  it('should push a history entry by default', () => {
    const pushState = jest.spyOn(window.history, 'pushState');
    const { result } = renderHook(() => useSearchParamsState(schema));

    act(() => {
      result.current[1]({ page: 2 });
    });

    expect(pushState).toHaveBeenCalledTimes(1);
  });

  it("should push a history entry with history: 'push'", () => {
    const pushState = jest.spyOn(window.history, 'pushState');
    const { result } = renderHook(() =>
      useSearchParamsState(schema, { history: 'push' }),
    );

    act(() => {
      result.current[1]({ page: 2 });
    });

    expect(pushState).toHaveBeenCalledTimes(1);
  });

  it('should reject the 2.x `replace` option at the type level', () => {
    // @ts-expect-error renamed to `history: 'replace'` in 3.0
    renderHook(() => useSearchParamsState(schema, { replace: true }));
  });

  it("should replace the history entry with history: 'replace'", () => {
    const pushState = jest.spyOn(window.history, 'pushState');
    const replaceState = jest.spyOn(window.history, 'replaceState');
    const { result } = renderHook(() =>
      useSearchParamsState(schema, { history: 'replace' }),
    );

    act(() => {
      result.current[1]({ page: 2 });
    });

    expect(replaceState).toHaveBeenCalledTimes(1);
    expect(pushState).not.toHaveBeenCalled();
  });
});

describe('getPersistedSearchParams', () => {
  it('should read values from the current URL', () => {
    window.history.replaceState(null, '', '/list?page=7&archived=true');

    expect(getPersistedSearchParams(schema)).toEqual({
      page: 7,
      query: '',
      archived: true,
      tags: [],
    });
  });
});

describe('persistSearchParams', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/list');
  });

  it('should write values to the URL', () => {
    persistSearchParams(schema, {
      page: 2,
      query: 'q',
      archived: true,
      tags: ['a'],
    });

    expect(getPersistedSearchParams(schema)).toEqual({
      page: 2,
      query: 'q',
      archived: true,
      tags: ['a'],
    });
  });

  it('should keep params outside the schema, like the hook (#11)', () => {
    window.history.replaceState(
      null,
      '',
      '/list?utm_source=mail&tab=reviews&page=1&filter=old',
    );

    persistSearchParams(
      { page: $Number({ defaultValue: 1 }), filter: $String() },
      { page: 2, filter: null },
    );

    // page is updated, filter (null) is removed, the rest is kept
    expect(
      Object.fromEntries(new URLSearchParams(window.location.search)),
    ).toEqual({ utm_source: 'mail', tab: 'reviews', page: '2' });
  });

  it('should remove a field set to its default with omitDefaults, keeping other params', () => {
    window.history.replaceState(null, '', '/list?utm_source=mail&page=5');

    persistSearchParams(
      { page: $Number({ defaultValue: 1 }), filter: $String() },
      { page: 1, filter: 'shoes' },
      { omitDefaults: true },
    );

    expect(
      Object.fromEntries(new URLSearchParams(window.location.search)),
    ).toEqual({ utm_source: 'mail', filter: 'shoes' });
  });

  it('should write the same URL as the hook', () => {
    const start = '/list?utm_source=mail&page=1';
    const data = { page: 3, query: 'q', archived: false, tags: ['a'] };

    window.history.replaceState(null, '', start);
    persistSearchParams(schema, data);
    const fromHelper = window.location.search;

    window.history.replaceState(null, '', start);
    const { result } = renderHook(() => useSearchParamsState(schema));
    act(() => {
      result.current[1](data);
    });

    expect(window.location.search).toBe(fromHelper);
  });

  it('should support the replace option', () => {
    const replaceState = jest.spyOn(window.history, 'replaceState');

    persistSearchParams(
      schema,
      { page: 2, query: '', archived: false, tags: [] as string[] },
      { history: 'replace' },
    );

    expect(replaceState).toHaveBeenCalledTimes(1);
    replaceState.mockRestore();
  });
});
