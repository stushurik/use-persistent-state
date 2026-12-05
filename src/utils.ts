import { EmptyValuesOption, resolveEmptyValues } from './emptyValues';
import {
  SchemaFromData,
  InferFromSchema,
  DataType,
  ReadonlyStorage,
} from './types';

export function getValues<T extends object>(
  schema: SchemaFromData<T>,
  storage: ReadonlyStorage,
  options?: EmptyValuesOption,
): T;
export function getValues<
  S extends Record<string, DataType<any>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(
  schema: S & { [K in keyof T]: DataType<T[K]> },
  storage: ReadonlyStorage,
  options?: EmptyValuesOption,
): T {
  const keys = Object.keys(schema);
  const context = { emptyValues: resolveEmptyValues(options?.emptyValues) };

  return keys.reduce(
    (acc, key) => ({
      ...acc,
      [key]: schema[key].deserialize(storage.get(key), context),
    }),
    {} as T,
  );
}

export function serialize<S extends Record<string, DataType<any, unknown>>>(
  schema: S,
  data: InferFromSchema<S>,
  options?: EmptyValuesOption,
): Record<keyof S, string | undefined>;
export function serialize<T extends object>(
  schema: SchemaFromData<T>,
  data: T,
  options?: EmptyValuesOption,
): Record<keyof T, string | undefined>;
export function serialize<
  S extends Record<string, DataType<any>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(
  schema: S & { [K in keyof T]: DataType<T[K]> },
  data: T,
  options?: EmptyValuesOption,
): Record<keyof T, string | undefined> {
  const context = { emptyValues: resolveEmptyValues(options?.emptyValues) };

  return Object.keys(schema).reduce(
    (acc, key) => ({
      ...acc,
      [key]:
        data[key] !== undefined && data[key] !== null
          ? schema[key].serialize(data[key], context)
          : undefined,
    }),
    {} as Record<keyof T, string | undefined>,
  );
}
