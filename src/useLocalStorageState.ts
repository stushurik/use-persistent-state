import { useCallback, useState } from 'react';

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
    (key: keyof T) => (parsed[key] ? String(parsed[key]) : null),
    [parsed],
  );

  const save = useCallback(
    (data: Record<keyof T, string | undefined>) => {
      setStored({ key, parsed: data });
      writeToLocalStorage(key, data);
    },
    [key],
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
