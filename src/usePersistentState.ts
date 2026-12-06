import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import {
  EmptyValues,
  EmptyValuesOption,
  resolveEmptyValues,
} from './emptyValues';
import { DataType, SchemaFromData, InferFromSchema, Storage } from './types';
import { getValues, serialize } from './utils';

// `Partial<T>` because an update may leave fields out. Fields that are left
// out are reset to their defaults, not kept (see `setData` below).
type Update<T> = Partial<T> | ((params: T) => Partial<T>);
type UpdateCallback<T> = (upd: Update<T>) => void;

const useIsomorphicLayoutEffect =
  typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * Stable string representation of the serialized values of `keys`.
 * Missing values are `null`. In the legacy emptyValues mode `''` counts as
 * missing too, because backends drop it; in the 'preserve' mode it's a value.
 */
const toSnapshot = (
  keys: string[],
  read: (key: string) => string | null | undefined,
  emptyValues: EmptyValues,
) =>
  JSON.stringify(
    keys.map((key) => {
      const value = read(key);

      return emptyValues === 'preserve' ? value ?? null : value || null;
    }),
  );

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
  { get, save }: Storage<Extract<keyof T, string>>,
  options?: EmptyValuesOption,
): [T, UpdateCallback<T>];
export function usePersistentState<
  S extends Record<string, DataType<any, unknown>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(
  schema: S & { [K in keyof T]: DataType<T[K], unknown> },
  { get, save }: Storage<keyof T>,
  options?: EmptyValuesOption,
): [T, UpdateCallback<T>] {
  const keys = Object.keys(schema);
  const schemaId = keys.join();
  const emptyValues = resolveEmptyValues(options?.emptyValues);
  const context = { emptyValues };

  const readFromStorage = () =>
    // Object.keys() returns string[], so keys are cast back to `keyof T`
    keys.reduce((acc, key) => {
      const serializedDataChunk = get(key as keyof T);

      acc[key as keyof T] = schema[key].deserialize(
        serializedDataChunk,
        context,
      );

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
  const storageSnapshot = toSnapshot(
    keys,
    (key) => get(key as keyof T),
    emptyValues,
  );
  const knownSnapshotRef = useRef(storageSnapshot);

  useIsomorphicLayoutEffect(() => {
    if (storageSnapshot === knownSnapshotRef.current) return;

    knownSnapshotRef.current = storageSnapshot;
    __setData(readFromStorage());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageSnapshot]);

  // setData stays stable while the schema keys are the same,
  // but must use the latest schema (defaults or data types may change)
  const schemaRef = useRef(schema);
  schemaRef.current = schema;
  const emptyValuesRef = useRef(emptyValues);
  emptyValuesRef.current = emptyValues;

  const setData = useCallback(
    (update: Update<T>) => {
      __setData((old) => {
        const schema = schemaRef.current;
        const options = { emptyValues: emptyValuesRef.current };

        const partialParamsAfterUpdate =
          typeof update === 'function' ? update(old) : update;

        // a storage that returns nothing yields the defaults; the update is
        // spread over them, so fields missing from the update get defaults
        const data = {
          ...getValues<T>(schema, { get: () => null }, options),
          ...partialParamsAfterUpdate,
        };

        const serialized = serialize(schema, data, options);

        knownSnapshotRef.current = toSnapshot(
          Object.keys(schema),
          (key) => serialized[key as keyof T],
          options.emptyValues,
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
