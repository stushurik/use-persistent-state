import { useCallback, useState } from 'react';

import {
  EmptyValuesOption,
  isPreserve,
  resolveEmptyValues,
} from './emptyValues';
import { isBrowser } from './environment';
import { DataType, SchemaFromData, InferFromSchema } from './types';
import { usePersistentState } from './usePersistentState';
import { getValues, serialize } from './utils';

type LocalStorageOptions = { key: string } & EmptyValuesOption;

/** Persists the state as one JSON object under `key` in localStorage. */
// `ReturnType<typeof usePersistentState<T>>` uses an instantiation expression
// (TS 4.7+): `usePersistentState<T>` fixes the hook's generic to this `T`, so
// the return type is exactly `[T, UpdateCallback<T>]` without exporting
// `UpdateCallback`. The implementation signature below uses the
// non-instantiated form; it isn't visible to callers.
export function useLocalStorageState<T extends object>(
  schema: SchemaFromData<T>,
  options: LocalStorageOptions,
): ReturnType<typeof usePersistentState<T>>;
export function useLocalStorageState<
  S extends Record<string, DataType<any, unknown>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(
  schema: S & { [K in keyof T]: DataType<T[K], unknown> },
  { key, emptyValues: emptyValuesOption }: LocalStorageOptions,
): ReturnType<typeof usePersistentState> {
  const emptyValues = resolveEmptyValues(emptyValuesOption);

  const readParsed = (): Record<keyof T, string | undefined> =>
    readFromLocalStorage(key) ??
    JSON.parse(JSON.stringify(useLocalStorageState.RESET_VALUE));

  const [stored, setStored] = useState(() => ({ key, parsed: readParsed() }));

  // the key changed: load the data stored under the new key
  // (usePersistentState picks it up because `get` returns new values)
  let { parsed } = stored;
  if (stored.key !== key) {
    parsed = readParsed();
    setStored({ key, parsed });
  }

  const get = useCallback(
    (key: keyof T) => readField(parsed, key, emptyValues === 'preserve'),
    [parsed, emptyValues],
  );

  const save = useCallback(
    (data: Record<keyof T, string | undefined>) => {
      setStored({ key, parsed: data });
      writeToLocalStorage(key, data);
    },
    [key],
  );

  return usePersistentState(
    schema,
    {
      get,
      save,
    },
    { emptyValues },
  );
}

/** One field of the stored object; `''` counts as missing in the legacy mode. */
function readField(
  parsed: Record<PropertyKey, unknown>,
  key: PropertyKey,
  preserve: boolean,
): string | null {
  const value = parsed[key];

  if (preserve)
    return value === null || value === undefined ? null : String(value);

  return value ? String(value) : null;
}

// A property assigned to a function declaration is an "expando" property:
// TypeScript (3.1+) types it automatically and emits it in the .d.ts as a
// namespace merged with the function, so `useLocalStorageState.RESET_VALUE`
// is part of the public types without a separate declaration.
useLocalStorageState.RESET_VALUE = {};

/**
 * Returns the object stored under `key`, or `null` if there is nothing usable:
 * the key is missing, the value is not a JSON object, or localStorage is
 * unavailable (disabled storage, sandboxed iframes, ...).
 */
function readFromLocalStorage(key: string): Record<string, any> | null {
  if (!isBrowser()) return null;

  try {
    const raw = localStorage.getItem(key);
    const parsed: unknown = raw === null ? null : JSON.parse(raw);

    return parsed !== null &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed)
      ? (parsed as Record<string, any>)
      : null;
  } catch {
    return null;
  }
}

function writeToLocalStorage(key: string, data: object) {
  if (!isBrowser()) return;

  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // storage is unavailable or full: keep working with the in-memory state
  }
}

export function getPersistedValues<T extends object>(
  schema: SchemaFromData<T>,
  options: LocalStorageOptions,
): T;
export function getPersistedValues<
  S extends Record<string, DataType<any>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(
  schema: S & { [K in keyof T]: DataType<T[K]> },
  { key, emptyValues }: LocalStorageOptions,
): T {
  const parsed = readFromLocalStorage(key) ?? {};
  const mode = resolveEmptyValues(emptyValues);

  return getValues<T>(
    schema,
    {
      get: (schemaKey) =>
        readField(parsed, schemaKey, isPreserve({ emptyValues: mode })),
    },
    { emptyValues: mode },
  );
}

// Schema-driven overload first, so that `data` is checked against the schema
// (see `serialize` in utils.ts for why the order matters).
export function persistValues<S extends Record<string, DataType<any, unknown>>>(
  schema: S,
  data: InferFromSchema<S>,
  options: LocalStorageOptions,
): void;
export function persistValues<T extends object>(
  schema: SchemaFromData<T>,
  data: T,
  options: LocalStorageOptions,
): void;
export function persistValues<
  S extends Record<string, DataType<any>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(
  schema: S & { [K in keyof T]: DataType<T[K]> },
  data: T,
  { key, emptyValues }: LocalStorageOptions,
): void {
  writeToLocalStorage(key, serialize<T>(schema, data, { emptyValues }));
}
