import { $Number, $String, $StringArray } from './dataTypes';
import { InferFromSchema, SchemaFromData } from './types';
import {
  getPersistedValues as getPersistedLocalStorageValues,
  persistValues as persistToLocalStorage,
} from './useLocalStorageState';
import {
  getPersistedValues as getPersistedSearchParams,
  persistValues as persistSearchParams,
} from './useSearchParamsState';
import { serialize } from './utils';

// These tests are mostly type-level: ts-jest type-checks this file, so a
// regression in the helper signatures fails the suite.
describe('helper type inference', () => {
  const schema = {
    page: $Number({ defaultValue: 1 }),
    filter: $String(),
    tags: $StringArray({ defaultValue: [] }),
  };

  beforeEach(() => {
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('should infer data from the schema in serialize', () => {
    expect(serialize(schema, { page: 2, filter: 'shoes', tags: [] })).toEqual({
      page: '2',
      filter: 'shoes',
      // the default, left out (omitDefaults)
      tags: undefined,
    });

    const serialized: Record<'page' | 'filter' | 'tags', string | undefined> =
      serialize(schema, { page: 2, filter: 'shoes', tags: ['a'] });

    expect(serialized.tags).toBe('a');
  });

  it('should infer data from the schema in persistToLocalStorage', () => {
    persistToLocalStorage(
      schema,
      { page: 2, filter: 'shoes', tags: [] },
      { key: 'k' },
    );

    expect(getPersistedLocalStorageValues(schema, { key: 'k' })).toEqual({
      page: 2,
      filter: 'shoes',
      tags: [],
    });
  });

  it('should infer data from the schema in persistSearchParams', () => {
    persistSearchParams(schema, { page: 2, filter: 'shoes', tags: ['a'] });

    expect(getPersistedSearchParams(schema)).toEqual({
      page: 2,
      filter: 'shoes',
      tags: ['a'],
    });
  });

  it('should still reject data that does not match the schema', () => {
    // @ts-expect-error: page must be a number
    serialize(schema, { page: '2', filter: null, tags: [] });
    // @ts-expect-error: tags is missing
    persistSearchParams(schema, { page: 2, filter: null });
    // @ts-expect-error: filter must be a string or null
    persistToLocalStorage(
      schema,
      { page: 2, filter: 1, tags: [] },
      { key: 'k' },
    );

    expect(true).toBe(true);
  });

  it('should keep supporting explicit type arguments', () => {
    type Filters = { page: number; query: string };

    const filtersSchema: SchemaFromData<Filters> = {
      page: $Number({ defaultValue: 1 }),
      query: $String({ defaultValue: '' }),
    };

    expect(serialize<Filters>(filtersSchema, { page: 1, query: 'q' })).toEqual({
      // the default, left out (omitDefaults)
      page: undefined,
      query: 'q',
    });
    expect(
      serialize<InferFromSchema<typeof schema>>(schema, {
        page: 1,
        filter: 'f',
        tags: [],
      }),
    ).toEqual({ page: undefined, filter: 'f', tags: undefined });
  });
});
