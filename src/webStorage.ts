import { useCallback, useState } from 'react';

import { isBrowser } from './environment';
import {
  DataType,
  SetStateOptions,
  SchemaFromData,
  InferFromSchema,
  WriteOptions,
} from './types';
import { usePersistentState } from './usePersistentState';
import { getValues, serializeUpdate } from './utils';

/*
 * Shared implementation of the Web Storage backends (localStorage and
 * sessionStorage): the state is one JSON object under `key`. The public hooks
 * and helpers in useLocalStorageState.ts / useSessionStorageState.ts only add
 * their typed signatures.
 */

export type WebStorageArea = 'localStorage' | 'sessionStorage';

/** Serialized fields as stored: one string per schema field. */
export type StoredFields = Record<string, string | undefined>;

export type VersionOptions = {
  /**
   * The version of the stored data's format. When set, it's stored next to
   * the data (`{ "__v": 2, ...fields }`), and data with another version is
   * passed to `migrate` (or ignored, if there's no `migrate`). Data stored
   * without a version counts as version `0`. Without `version` the stored
   * format is unchanged.
   */
  version?: number;
  /**
   * Converts stored data of another version (`storedVersion`) to the current
   * one. It gets and returns the serialized fields (strings). The result is
   * written back once. If it throws, the defaults are used.
   */
  migrate?: (stored: StoredFields, storedVersion: number) => StoredFields;
};

export type WebStorageOptions = { key: string } & WriteOptions & VersionOptions;

/** The property that holds the version; a schema can't use it as a field. */
const VERSION_FIELD = '__v';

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

/** Writes `data`, with the version first if there is one. */
function writeFields(
  area: WebStorageArea,
  key: string,
  data: object,
  version: number | undefined,
) {
  writeToWebStorage(
    area,
    key,
    version === undefined ? data : { [VERSION_FIELD]: version, ...data },
  );
}

/**
 * The stored fields for the current version: as stored when there's no
 * `version`, migrated (and written back) when the stored version differs,
 * and `null` when nothing usable is stored.
 */
function readFields(
  area: WebStorageArea,
  { key, version, migrate }: WebStorageOptions,
): Record<string, any> | null {
  const parsed = readFromWebStorage(area, key);

  if (parsed === null || version === undefined) return parsed;

  // data stored without a version (1.x, or before `version` was added) is 0
  const { [VERSION_FIELD]: storedVersion = 0, ...fields } = parsed;

  if (typeof storedVersion !== 'number' || !Number.isFinite(storedVersion)) {
    return null;
  }
  if (storedVersion === version) return fields;
  if (!migrate) return null;

  try {
    const migrated = migrate(fields, storedVersion);

    writeFields(area, key, migrated, version);

    return migrated;
  } catch {
    return null;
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
 */
export function useWebStorageState<
  S extends Record<string, DataType<any, unknown>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(
  area: WebStorageArea,
  schema: S & { [K in keyof T]: DataType<T[K], unknown> },
  options: WebStorageOptions,
): ReturnType<typeof usePersistentState> {
  const { key, version, omitDefaults } = options;
  // a migration runs at most once per key: the first read writes the
  // migrated data back with the current version
  // nothing stored reads as an empty object, i.e. the defaults
  const readParsed = () =>
    (readFields(area, options) ?? {}) as Record<keyof T, string | undefined>;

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
      writeFields(area, key, data, version);
    },
    [area, key, version],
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
  options: WebStorageOptions,
): T {
  const parsed = readFields(area, options) ?? {};

  return getValues<T>(schema, {
    get: (schemaKey) => readField(parsed, schemaKey),
  });
}

export type PersistWebStorageOptions = WebStorageOptions & SetStateOptions;

export function persistWebStorageValues<T extends object>(
  area: WebStorageArea,
  schema: SchemaFromData<T>,
  data: Partial<T>,
  options: PersistWebStorageOptions,
) {
  // like the hook: the update is merged into the stored fields (only the
  // schema's), unless it replaces them
  const stored = options.replace ? {} : readFields(area, options) ?? {};
  const current = Object.fromEntries(
    Object.keys(schema)
      .filter((field) => stored[field] !== null && stored[field] !== undefined)
      .map((field) => [field, String(stored[field])]),
  );

  writeFields(
    area,
    options.key,
    { ...current, ...serializeUpdate<T>(schema, data, options) },
    options.version,
  );
}
