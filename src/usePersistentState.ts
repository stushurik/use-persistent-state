import { useCallback, useRef, useSyncExternalStore } from 'react';

import {
  DataType,
  SchemaFromData,
  InferFromSchema,
  SetStateOptions,
  Storage,
  WriteOptions,
} from './types';
import { getValues, serialize } from './utils';

// `Partial<T>` because an update may leave fields out. Fields that are left
// out keep their values, or get their defaults with `{ replace: true }`
// (see `setData` below).
type Update<T> = Partial<T> | ((params: T) => Partial<T>);
type UpdateCallback<T> = (upd: Update<T>, options?: SetStateOptions) => void;

/** `update` without the fields that are `undefined`: those keep their value. */
const definedFields = <T extends object>(update: Partial<T>): Partial<T> =>
  Object.fromEntries(
    Object.entries(update).filter(([, value]) => value !== undefined),
  ) as Partial<T>;

/**
 * Stable string representation of the serialized values of `keys`.
 * Missing values (`null` / `undefined`) are `null`; `''` is a value.
 */
const toSnapshot = (
  keys: string[],
  read: (key: string) => string | null | undefined,
) => JSON.stringify(keys.map((key) => read(key) ?? null));

/**
 * What the hook shows and what it has seen of the storage:
 * - `seen`: the storage snapshot at the last read. The state is re-read only
 *   when the storage's snapshot changes, so a storage that doesn't reflect
 *   writes (or reflects them later, like a router) keeps the written state.
 * - `known`: the snapshot `data` corresponds to. After a write it's the
 *   written snapshot, so the storage catching up doesn't cause a re-read.
 */
type Cache<T> = { schemaId: string; seen: string; known: string; data: T };

const noSubscription = () => () => {};

/**
 * Backend-agnostic `useState`-like hook. The state type is inferred from the
 * schema: `{ page: $Number({ defaultValue: 1 }), filter: $String() }` gives
 * `{ page: number; filter: string | null }`.
 */
// Public overload. `T` is inferred by reverse-mapping `SchemaFromData<T>`
// (see types.ts). `Extract<keyof T, string>` narrows the storage's `get(key)`
// to the schema's field names; `Extract` drops `number`/`symbol` keys, since
// storage keys are strings. The second signature is the implementation one
// (see the overload pattern note in utils.ts).
export function usePersistentState<T extends object>(
  schema: SchemaFromData<T>,
  storage: Storage<Extract<keyof T, string>>,
  options?: WriteOptions,
): [T, UpdateCallback<T>];
export function usePersistentState<
  S extends Record<string, DataType<any, unknown>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(
  schema: S & { [K in keyof T]: DataType<T[K], unknown> },
  storage: Storage<keyof T>,
  options?: WriteOptions,
): [T, UpdateCallback<T>] {
  const { get, save, subscribe: storageSubscribe } = storage;
  const getServerValue = storage.getServerValue ?? get;
  const keys = Object.keys(schema);
  const schemaId = keys.join();

  const read = (readField: (key: keyof T) => string | null) =>
    // Object.keys() returns string[], so keys are cast back to `keyof T`
    keys.reduce((acc, key) => {
      acc[key as keyof T] = schema[key].deserialize(readField(key as keyof T));

      return acc;
    }, {} as T);

  const cacheRef = useRef<Cache<T> | null>(null);
  const serverCacheRef = useRef<{ snapshot: string; data: T } | null>(null);

  // Called by React during render and after store notifications. Returns the
  // same object until the state changes (useSyncExternalStore requires it,
  // and it keeps renders and effects from re-running: see renderCounts.spec).
  const getSnapshot = (): T => {
    const seen = toSnapshot(keys, (key) => get(key as keyof T));
    const cache = cacheRef.current;

    if (cache && cache.schemaId === schemaId) {
      if (seen === cache.seen) return cache.data;

      cache.seen = seen;
      if (seen === cache.known) return cache.data;
    }

    cacheRef.current = { schemaId, seen, known: seen, data: read(get) };

    return cacheRef.current.data;
  };

  const getServerSnapshot = (): T => {
    const snapshot = toSnapshot(keys, (key) => getServerValue(key as keyof T));

    if (serverCacheRef.current?.snapshot !== snapshot) {
      serverCacheRef.current = { snapshot, data: read(getServerValue) };
    }

    return serverCacheRef.current.data;
  };

  // The hook's own writes re-render it even if the storage has no
  // `subscribe`, or doesn't reflect the write (a write-only storage).
  const ownListenersRef = useRef(new Set<() => void>());
  const subscribe = useCallback(
    (listener: () => void) => {
      const ownListeners = ownListenersRef.current;
      ownListeners.add(listener);
      const unsubscribe = (storageSubscribe ?? noSubscription)(listener);

      return () => {
        ownListeners.delete(listener);
        unsubscribe();
      };
    },
    [storageSubscribe],
  );

  const data = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  // setData is memoized by schema keys only, so it reads the latest schema,
  // `save` (e.g. useLocalStorageState's `save` changes together with `key`)
  // and options from refs.
  const schemaRef = useRef(schema);
  schemaRef.current = schema;
  const saveRef = useRef(save);
  saveRef.current = save;
  const writeOptionsRef = useRef(options);
  writeOptionsRef.current = options;

  const setData = useCallback(
    (update: Update<T>, setStateOptions?: SetStateOptions) => {
      const schema = schemaRef.current;
      const cache = cacheRef.current!;

      // The next state is computed here, in the event handler, not in a React
      // state updater: updaters run during render and must be pure, while
      // setData writes to the storage (with React Router's `setSearchParams`
      // that would update another component during render). A function update
      // gets the latest state, including earlier updates in the same event.
      const partialParamsAfterUpdate =
        typeof update === 'function' ? update(cache.data) : update;

      // merge into the latest state, or, with `replace`, into the defaults
      // (a storage that returns nothing yields the defaults)
      const base = setStateOptions?.replace
        ? getValues<T>(schema, { get: () => null })
        : cache.data;
      const data = { ...base, ...definedFields(partialParamsAfterUpdate) };
      const serialized = serialize(schema, data, writeOptionsRef.current);

      cache.data = data;
      cache.known = toSnapshot(
        Object.keys(schema),
        (key) => serialized[key as keyof T],
      );
      saveRef.current(serialized);
      ownListenersRef.current.forEach((listener) => listener());
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [schemaId],
  );

  return [data, setData];
}
