import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { DataType, SchemaFromData, InferFromSchema, Storage } from './types';
import { getValues, serialize } from './utils';

type Update<T> = Partial<T> | ((params: T) => Partial<T>);
type UpdateCallback<T> = (upd: Update<T>) => void;

const useIsomorphicLayoutEffect =
  typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * Stable string representation of the serialized values of `keys`.
 * Empty and missing values are treated the same, because backends drop them.
 */
const toSnapshot = (
  keys: string[],
  read: (key: string) => string | null | undefined,
) => JSON.stringify(keys.map((key) => read(key) || null));

export function usePersistentState<T extends object>(
  schema: SchemaFromData<T>,
  { get, save }: Storage<Extract<keyof T, string>>,
): [T, UpdateCallback<T>];
export function usePersistentState<
  S extends Record<string, DataType<any, unknown>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(
  schema: S & { [K in keyof T]: DataType<T[K], unknown> },
  { get, save }: Storage<keyof T>,
): [T, UpdateCallback<T>] {
  const keys = Object.keys(schema);
  const schemaId = keys.join();

  const readFromStorage = () =>
    keys.reduce((acc, key) => {
      const serializedDataChunk = get(key as keyof T);

      acc[key as keyof T] = schema[key].deserialize(serializedDataChunk);

      return acc;
    }, {} as T);

  const [data, __setData] = useState(readFromStorage);

  // setData is memoized by schema keys only, so it must read the latest
  // `save` (e.g. useLocalStorageState's `save` changes together with `key`)
  const saveRef = useRef(save);
  saveRef.current = save;

  // What the storage contains right now vs. what this hook last read or wrote.
  // A difference means the storage was changed from outside (back/forward
  // navigation, another storage key, a custom storage updating itself, ...).
  const storageSnapshot = toSnapshot(keys, (key) => get(key as keyof T));
  const knownSnapshotRef = useRef(storageSnapshot);

  useIsomorphicLayoutEffect(() => {
    if (storageSnapshot === knownSnapshotRef.current) return;

    knownSnapshotRef.current = storageSnapshot;
    __setData(readFromStorage());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageSnapshot]);

  const setData = useCallback(
    (update: Update<T>) => {
      __setData((old) => {
        const partialParamsAfterUpdate =
          typeof update === 'function' ? update(old) : update;

        const data = {
          ...getValues<T>(schema, { get: () => null }),
          ...partialParamsAfterUpdate,
        };

        const serialized = serialize(schema, data);

        knownSnapshotRef.current = toSnapshot(
          Object.keys(schema),
          (key) => serialized[key as keyof T],
        );
        saveRef.current(serialized);

        return data;
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [schemaId],
  );

  return [data, setData];
}
