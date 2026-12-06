import { useCallback, useState } from 'react';

import { isBrowser } from './environment';
import {
  DataType,
  SchemaFromData,
  InferFromSchema,
  WriteOptions,
} from './types';
import { usePersistentState } from './usePersistentState';
import { getValues, serialize } from './utils';

/*
 * Shared implementation of the Web Storage backends (localStorage and
 * sessionStorage): the state is one JSON object under `key`. The public hooks
 * and helpers in useLocalStorageState.ts / useSessionStorageState.ts only add
 * their typed signatures.
 */

export type WebStorageArea = 'localStorage' | 'sessionStorage';

export type WebStorageOptions = { key: string } & WriteOptions;

/**
 * Returns the object stored under `key`, or `null` if there is nothing usable:
 * the key is missing, the value is not a JSON object, or the storage is
 * unavailable (disabled storage, sandboxed iframes, ...). Accessing
 * `window.localStorage` itself can throw, so it happens inside the `try`.
 */
export function readFromWebStorage(
  area: WebStorageArea,
  key: string,
): Record<string, any> | null {
  if (!isBrowser()) return null;

  try {
    const raw = window[area].getItem(key);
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

export function writeToWebStorage(
  area: WebStorageArea,
  key: string,
  data: object,
) {
  if (!isBrowser()) return;

  try {
    window[area].setItem(key, JSON.stringify(data));
  } catch {
    // storage is unavailable or full: keep working with the in-memory state
  }
}

/** One field of the stored object; `null` if it's missing. */
function readField(
  parsed: Record<PropertyKey, unknown>,
  key: PropertyKey,
): string | null {
  const value = parsed[key];

  return value === null || value === undefined ? null : String(value);
}

/**
 * The hook behind `useLocalStorageState` / `useSessionStorageState`.
 * `getEmptyValue` gives the object used when nothing is stored.
 */
export function useWebStorageState<
  S extends Record<string, DataType<any, unknown>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(
  area: WebStorageArea,
  schema: S & { [K in keyof T]: DataType<T[K], unknown> },
  { key, omitDefaults }: WebStorageOptions,
  getEmptyValue: () => object,
): ReturnType<typeof usePersistentState> {
  const readParsed = (): Record<keyof T, string | undefined> =>
    readFromWebStorage(area, key) ??
    JSON.parse(JSON.stringify(getEmptyValue()));

  const [stored, setStored] = useState(() => ({ key, parsed: readParsed() }));

  // the key changed: load the data stored under the new key
  // (usePersistentState picks it up because `get` returns new values)
  let { parsed } = stored;
  if (stored.key !== key) {
    parsed = readParsed();
    setStored({ key, parsed });
  }

  const get = useCallback((key: keyof T) => readField(parsed, key), [parsed]);

  const save = useCallback(
    (data: Record<keyof T, string | undefined>) => {
      setStored({ key, parsed: data });
      writeToWebStorage(area, key, data);
    },
    [area, key],
  );

  return usePersistentState(
    schema,
    {
      get,
      save,
    },
    { omitDefaults },
  );
}

export function getPersistedWebStorageValues<T extends object>(
  area: WebStorageArea,
  schema: SchemaFromData<T>,
  { key }: WebStorageOptions,
): T {
  const parsed = readFromWebStorage(area, key) ?? {};

  return getValues<T>(schema, {
    get: (schemaKey) => readField(parsed, schemaKey),
  });
}

export function persistWebStorageValues<T extends object>(
  area: WebStorageArea,
  schema: SchemaFromData<T>,
  data: T,
  { key, omitDefaults }: WebStorageOptions,
) {
  writeToWebStorage(area, key, serialize<T>(schema, data, { omitDefaults }));
}
