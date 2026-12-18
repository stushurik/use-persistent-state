import { useCallback } from 'react';

import { isBrowser } from './environment';
import {
  DataType,
  SchemaFromData,
  InferFromSchema,
  SetStateOptions,
  WriteOptions,
} from './types';
import { usePersistentState } from './usePersistentState';
import {
  getCurrentSearchParams,
  SetQueryOptions,
  setURLSearchParams,
  subscribeToUrl,
} from './useSearchParams';
import { getValues, serializeUpdate } from './utils';

type SearchParamsOptions = SetQueryOptions & WriteOptions;
type PersistSearchParamsOptions = SearchParamsOptions & SetStateOptions;

/**
 * The current query params with the serialized schema fields applied: fields
 * with a value are set, missing (`undefined`) fields are removed, and params
 * outside the schema are kept. `''` is a value and stays (`?query=`).
 */
const mergeWithCurrentParams = (data: Record<string, string | undefined>) => {
  const current = Object.fromEntries(
    new URLSearchParams(isBrowser() ? window.location.search : ''),
  );

  return Object.fromEntries(
    Object.entries({ ...current, ...data }).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    ),
  );
};

const readSearchParam = (key: PropertyKey) =>
  getCurrentSearchParams().get(String(key));
const noServerValue = () => null;

/** Persists each schema field as its own URL query param. */
// Same typing as `useLocalStorageState`: a public overload that infers `T`
// from the schema and returns `ReturnType<typeof usePersistentState<T>>`,
// plus an implementation signature (see the overload pattern note in
// utils.ts).
export function useSearchParamsState<T extends object>(
  schema: SchemaFromData<T>,
  options?: SearchParamsOptions,
): ReturnType<typeof usePersistentState<T>>;
export function useSearchParamsState<
  S extends Record<string, DataType<any, unknown>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(
  schema: S & { [K in keyof T]: DataType<T[K], unknown> },
  options?: SearchParamsOptions,
): ReturnType<typeof usePersistentState> {
  const history = options?.history;
  const save = useCallback(
    (data: Record<keyof T, string | undefined>) => {
      setURLSearchParams(mergeWithCurrentParams(data), { history });
    },
    [history],
  );

  return usePersistentState(
    schema,
    {
      get: readSearchParam,
      // the server doesn't know the URL here: it renders the defaults
      getServerValue: noServerValue,
      save,
      subscribe: subscribeToUrl,
    },
    { omitDefaults: options?.omitDefaults },
  );
}

export function getPersistedValues<T extends object>(
  schema: SchemaFromData<T>,
): T;
export function getPersistedValues<
  S extends Record<string, DataType<any>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(schema: S & { [K in keyof T]: DataType<T[K]> }): T {
  const aUrlSearchParams = new URLSearchParams(
    isBrowser() ? document.location.search : '',
  );

  return getValues<T>(schema, {
    get: (key) => aUrlSearchParams.get(key as string),
  });
}

// Schema-driven overload first, so that `data` is checked against the schema
// (see `serialize` in utils.ts for why the order matters).
export function persistValues<S extends Record<string, DataType<any, unknown>>>(
  schema: S,
  data: Partial<InferFromSchema<S>>,
  options?: PersistSearchParamsOptions,
): void;
export function persistValues<T extends object>(
  schema: SchemaFromData<T>,
  data: Partial<T>,
  options?: PersistSearchParamsOptions,
): void;
export function persistValues<
  S extends Record<string, DataType<any>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(
  schema: S & { [K in keyof T]: DataType<T[K]> },
  data: Partial<T>,
  options?: PersistSearchParamsOptions,
): void {
  // like the hook: only the updated fields change (all schema fields with
  // `replace`), other params are kept
  setURLSearchParams(
    mergeWithCurrentParams(serializeUpdate<T>(schema, data, options)),
    { history: options?.history },
  );
}
