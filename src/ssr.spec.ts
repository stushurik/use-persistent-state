/**
 * @jest-environment node
 */
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';

import { $Number, $String } from './dataTypes';
import { InferFromSchema } from './types';
import {
  getPersistedValues as getPersistedLocalStorageValues,
  persistValues as persistToLocalStorage,
  useLocalStorageState,
} from './useLocalStorageState';
import { getCurrentSearchParams } from './useSearchParams';
import {
  getPersistedValues as getPersistedSearchParams,
  persistValues as persistSearchParams,
  useSearchParamsState,
} from './useSearchParamsState';
import {
  getPersistedValues as getPersistedSessionStorageValues,
  persistValues as persistToSessionStorage,
  useSessionStorageState,
} from './useSessionStorageState';

const schema = {
  page: $Number({ defaultValue: 1 }),
  query: $String(),
};

describe('server-side rendering', () => {
  it('should run in an environment without window', () => {
    expect(typeof window).toBe('undefined');
  });

  it('should render useLocalStorageState with defaults', () => {
    function Component() {
      const [state] = useLocalStorageState(schema, { key: 'ssr' });

      return createElement('p', null, `${state.page}:${state.query}`);
    }

    expect(renderToString(createElement(Component))).toBe('<p>1:null</p>');
  });

  it('should render useSessionStorageState with defaults', () => {
    function Component() {
      const [state] = useSessionStorageState(schema, { key: 'ssr' });

      return createElement('p', null, `${state.page}:${state.query}`);
    }

    expect(renderToString(createElement(Component))).toBe('<p>1:null</p>');
  });

  it('should render useSearchParamsState with defaults', () => {
    function Component() {
      const [state] = useSearchParamsState(schema);

      return createElement('p', null, `${state.page}:${state.query}`);
    }

    expect(renderToString(createElement(Component))).toBe('<p>1:null</p>');
  });

  it('should return defaults from the non-hook getters', () => {
    expect(getPersistedLocalStorageValues(schema, { key: 'ssr' })).toEqual({
      page: 1,
      query: null,
    });
    expect(getPersistedSessionStorageValues(schema, { key: 'ssr' })).toEqual({
      page: 1,
      query: null,
    });
    expect(getPersistedSearchParams(schema)).toEqual({ page: 1, query: null });
  });

  it('should read empty URL params', () => {
    expect(getCurrentSearchParams().toString()).toBe('');
  });

  it('should make the non-hook writers no-ops', () => {
    const data: InferFromSchema<typeof schema> = { page: 2, query: 'q' };

    expect(() =>
      persistToLocalStorage(schema, data, { key: 'ssr' }),
    ).not.toThrow();
    expect(() =>
      persistToSessionStorage(schema, data, { key: 'ssr' }),
    ).not.toThrow();
    expect(() => persistSearchParams(schema, data)).not.toThrow();
  });
});
