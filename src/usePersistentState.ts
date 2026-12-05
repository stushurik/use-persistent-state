import { useCallback, useRef, useState } from 'react';

import { EmptyValuesOption, resolveEmptyValues } from './emptyValues';
import { DataType, SchemaFromData, InferFromSchema, Storage } from './types';
import { getValues, serialize } from './utils';

type Update<T> = Partial<T> | ((params: T) => Partial<T>);
type UpdateCallback<T> = (upd: Update<T>) => void;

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
  const schemaId = Object.keys(schema).join();
  const emptyValues = resolveEmptyValues(options?.emptyValues);
  const context = { emptyValues };

  const [data, __setData] = useState(() => {
    return Object.keys(schema).reduce((acc, key) => {
      const serializedDataChunk = get(key as keyof T);

      acc[key as keyof T] = schema[key].deserialize(
        serializedDataChunk,
        context,
      );

      return acc;
    }, {} as T);
  });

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

        const data = {
          ...getValues<T>(schema, { get: () => null }, options),
          ...partialParamsAfterUpdate,
        };

        save(serialize(schema, data, options));

        return data;
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [schemaId],
  );

  return [data, setData];
}
