import { useCallback } from 'react';

import { EmptyValuesOption, resolveEmptyValues } from './emptyValues';
import { isBrowser } from './environment';
import { DataType, SchemaFromData, InferFromSchema } from './types';
import { usePersistentState } from './usePersistentState';
import {
  useSearchParams,
  SetQueryOptions,
  setURLSearchParams,
} from './useSearchParams';
import { getValues, serialize } from './utils';

type SearchParamsOptions = SetQueryOptions & EmptyValuesOption;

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
  const [searchParams, setSearchParams] = useSearchParams();
  const emptyValues = resolveEmptyValues(options?.emptyValues);

  const save = useCallback(
    (data: Record<keyof T, string | undefined>) => {
      const allParams = [
        ...new URLSearchParams(window.location.search).entries(),
      ];
      const params = allParams.reduce<Record<string, string>>(
        (acc, [key, val]) => {
          acc[key] = val;
          return acc;
        },
        {},
      );

      // drop missing values; in the legacy mode '' also means "no value"
      const nextParams = Object.fromEntries(
        Object.entries({ ...params, ...data }).filter(([, value]) =>
          emptyValues === 'preserve' ? value !== undefined : value,
        ),
      );

      setSearchParams(nextParams, { replace: options?.replace });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [setSearchParams, emptyValues],
  );

  return usePersistentState(
    schema,
    {
      get: searchParams.get.bind(searchParams),
      save,
    },
    { emptyValues },
  );
}

export function getPersistedValues<T extends object>(
  schema: SchemaFromData<T>,
  options?: EmptyValuesOption,
): T;
export function getPersistedValues<
  S extends Record<string, DataType<any>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(
  schema: S & { [K in keyof T]: DataType<T[K]> },
  options?: EmptyValuesOption,
): T {
  const aUrlSearchParams = new URLSearchParams(
    isBrowser() ? document.location.search : '',
  );

  return getValues<T>(
    schema,
    {
      get: (key) => aUrlSearchParams.get(key as string),
    },
    options,
  );
}

// Schema-driven overload first, so that `data` is checked against the schema
// (see `serialize` in utils.ts for why the order matters).
export function persistValues<S extends Record<string, DataType<any, unknown>>>(
  schema: S,
  data: InferFromSchema<S>,
  options?: SearchParamsOptions,
): void;
export function persistValues<T extends object>(
  schema: SchemaFromData<T>,
  data: T,
  options?: SearchParamsOptions,
): void;
export function persistValues<
  S extends Record<string, DataType<any>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(
  schema: S & { [K in keyof T]: DataType<T[K]> },
  data: T,
  options?: SearchParamsOptions,
): void {
  setURLSearchParams(serialize(schema, data, options), {
    replace: options?.replace,
  });
}
