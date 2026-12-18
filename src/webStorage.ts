import { useCallback } from 'react';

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

/*
 * Each `area` + `key` is an external store shared by every hook and helper
 * on the page: writes notify the hooks subscribed to that key, and the
 * `storage` event brings in changes from other tabs.
 */
const storeId = (area: WebStorageArea, key: string) => `${area}:${key}`;

const listeners = new Map<string, Set<() => void>>();

const notify = (id: string) =>
  listeners.get(id)?.forEach((listener) => listener());

/**
 * Raw values that couldn't be written (storage full or unavailable). They're
 * read instead of the storage until a write succeeds, so the hooks keep
 * working in memory.
 */
const unsavedValues = new Map<string, string>();

/** For tests: forget the in-memory values. */
export const resetUnsavedWebStorageValues = () => unsavedValues.clear();

/** The raw stored string, or `null`; accessing `window.localStorage` itself can throw. */
function readRaw(area: WebStorageArea, key: string): string | null {
  if (!isBrowser()) return null;

  const unsaved = unsavedValues.get(storeId(area, key));
  if (unsaved !== undefined) return unsaved;

  try {
    return window[area].getItem(key);
  } catch {
    return null;
  }
}

const parseCache = new Map<
  string,
  { raw: string | null; parsed: Record<string, any> | null }
>();

/**
 * Returns the object stored under `key`, or `null` if there is nothing usable:
 * the key is missing, the value is not a JSON object, or the storage is
 * unavailable (disabled storage, sandboxed iframes, ...). The hooks read on
 * every render, so the value is parsed once per stored string.
 */
function readFromWebStorage(
  area: WebStorageArea,
  key: string,
): Record<string, any> | null {
  const id = storeId(area, key);
  const raw = readRaw(area, key);
  const cached = parseCache.get(id);

  if (cached && cached.raw === raw) return cached.parsed;

  let parsed: Record<string, any> | null = null;
  try {
    const value: unknown = raw === null ? null : JSON.parse(raw);

    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      parsed = value as Record<string, any>;
    }
  } catch {
    // corrupted JSON reads as nothing stored
  }
  parseCache.set(id, { raw, parsed });

  return parsed;
}

/**
 * Writes `data` and, unless `silent`, notifies the hooks using this key.
 * A failed write keeps the value in memory instead.
 */
function writeToWebStorage(
  area: WebStorageArea,
  key: string,
  data: object,
  silent: boolean,
) {
  if (!isBrowser()) return;

  const id = storeId(area, key);
  const raw = JSON.stringify(data);

  try {
    window[area].setItem(key, raw);
    unsavedValues.delete(id);
  } catch {
    // storage is unavailable or full: keep working with the in-memory value
    unsavedValues.set(id, raw);
  }
  if (!silent) notify(id);
}

/** Subscribes to changes of one key, in this tab and in other tabs. */
export function subscribeToWebStorage(
  area: WebStorageArea,
  key: string,
  listener: () => void,
) {
  const id = storeId(area, key);
  const keyListeners = listeners.get(id) ?? new Set();
  keyListeners.add(listener);
  listeners.set(id, keyListeners);

  // another tab changed the key (`key` is null when it cleared the storage)
  const onStorage = (event: StorageEvent) => {
    let storageArea: globalThis.Storage | undefined;
    try {
      storageArea = window[area];
    } catch {
      return;
    }
    if (
      event.storageArea === storageArea &&
      (event.key === key || event.key === null)
    ) {
      unsavedValues.delete(id);
      listener();
    }
  };
  window.addEventListener('storage', onStorage);

  return () => {
    keyListeners.delete(listener);
    if (keyListeners.size === 0) listeners.delete(id);
    window.removeEventListener('storage', onStorage);
  };
}

/** Writes `data`, with the version first if there is one. */
function writeFields(
  area: WebStorageArea,
  key: string,
  data: object,
  version: number | undefined,
  silent = false,
) {
  writeToWebStorage(
    area,
    key,
    version === undefined ? data : { [VERSION_FIELD]: version, ...data },
    silent,
  );
}

const fieldsCache = new Map<
  string,
  {
    parsed: Record<string, any> | null;
    version: number | undefined;
    migrate: VersionOptions['migrate'];
    fields: Record<string, any> | null;
  }
>();

/**
 * The stored fields for the current version: as stored when there's no
 * `version`, migrated (and written back) when the stored version differs,
 * and `null` when nothing usable is stored. The result is cached per stored
 * value, so a failing `migrate` isn't retried on every render.
 */
function readFields(
  area: WebStorageArea,
  options: WebStorageOptions,
): Record<string, any> | null {
  const { key, version, migrate } = options;
  const parsed = readFromWebStorage(area, key);

  if (parsed === null || version === undefined) return parsed;

  const id = storeId(area, key);
  const cached = fieldsCache.get(id);
  if (
    cached &&
    cached.parsed === parsed &&
    cached.version === version &&
    cached.migrate === migrate
  ) {
    return cached.fields;
  }

  const fields = migrateFields(area, options, parsed);
  // after a migration the stored value changed: cache it under the new value
  fieldsCache.set(id, {
    parsed: readFromWebStorage(area, key),
    version,
    migrate,
    fields,
  });

  return fields;
}

function migrateFields(
  area: WebStorageArea,
  { key, version, migrate }: WebStorageOptions,
  parsed: Record<string, any>,
): Record<string, any> | null {
  // data stored without a version (1.x, or before `version` was added) is 0
  const { [VERSION_FIELD]: storedVersion = 0, ...fields } = parsed;

  if (typeof storedVersion !== 'number' || !Number.isFinite(storedVersion)) {
    return null;
  }
  if (storedVersion === version) return fields;
  if (!migrate) return null;

  try {
    const migrated = migrate(fields, storedVersion);

    // silent: this can run during render, and the data didn't change for
    // the other hooks, which migrate the same way
    writeFields(area, key, migrated, version, true);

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

const noServerValue = () => null;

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

  // Reads the storage itself (parsed once per stored value), so a changed
  // `key`, another component or another tab is picked up. Nothing stored
  // reads as the defaults. A migration runs on the first read and is written
  // back, so it runs once.
  const get = (field: keyof T) =>
    readField(readFields(area, options) ?? {}, field);

  const save = useCallback(
    (data: Record<keyof T, string | undefined>) => {
      writeFields(area, key, data, version);
    },
    [area, key, version],
  );

  const subscribe = useCallback(
    (listener: () => void) => subscribeToWebStorage(area, key, listener),
    [area, key],
  );

  return usePersistentState(
    schema,
    {
      get,
      // the server can't read the browser's storage: it renders the defaults,
      // and so does hydration
      getServerValue: noServerValue,
      save,
      subscribe,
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
