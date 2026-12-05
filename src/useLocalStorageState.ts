import { useCallback, useState } from 'react';

import { isBrowser } from './environment';
import { DataType, SchemaFromData, InferFromSchema } from './types';
import { usePersistentState } from './usePersistentState';
import { getValues, serialize } from './utils';

export function useLocalStorageState<T extends object>(
  schema: SchemaFromData<T>,
  { key }: { key: string },
): ReturnType<typeof usePersistentState<T>>;
export function useLocalStorageState<
  S extends Record<string, DataType<any, unknown>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(
  schema: S & { [K in keyof T]: DataType<T[K], unknown> },
  { key }: { key: string },
): ReturnType<typeof usePersistentState> {
  const [parsed, setParsed] = useState<Record<keyof T, string | undefined>>(
    () =>
      readFromLocalStorage(key) ??
      JSON.parse(JSON.stringify(useLocalStorageState.RESET_VALUE)),
  );

  const get = useCallback(
    (key: keyof T) => (parsed[key] ? String(parsed[key]) : null),
    [parsed],
  );

  const save = useCallback(
    (data: Record<keyof T, string | undefined>) => {
      setParsed(data);
      writeToLocalStorage(key, data);
    },
    [setParsed, key],
  );

  return usePersistentState(schema, {
    get,
    save,
  });
}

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
  { key }: { key: string },
): T;
export function getPersistedValues<
  S extends Record<string, DataType<any>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(schema: S & { [K in keyof T]: DataType<T[K]> }, { key }: { key: string }): T {
  const parsed = readFromLocalStorage(key) ?? {};

  return getValues<T>(schema, { get: (schemaKey) => parsed[schemaKey] });
}

export function persistValues<S extends Record<string, DataType<any, unknown>>>(
  schema: S,
  data: InferFromSchema<S>,
  { key }: { key: string },
): void;
export function persistValues<T extends object>(
  schema: SchemaFromData<T>,
  data: T,
  { key }: { key: string },
): void;
export function persistValues<
  S extends Record<string, DataType<any>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(
  schema: S & { [K in keyof T]: DataType<T[K]> },
  data: T,
  { key }: { key: string },
): void {
  writeToLocalStorage(key, serialize<T>(schema, data));
}
