import { EmptyValuesOption, resolveEmptyValues } from './emptyValues';
import {
  SchemaFromData,
  InferFromSchema,
  DataType,
  ReadonlyStorage,
} from './types';

/*
 * Overload pattern used by every hook and helper in this package:
 *
 * 1. Public overloads: the only signatures callers see. They either take
 *    `schema: SchemaFromData<T>` and infer `T` by reverse-mapping the schema
 *    (see `SchemaFromData` in types.ts), or take `schema: S` and compute the
 *    data type as `InferFromSchema<S>`. Callers can also pass `T` explicitly,
 *    e.g. `getValues<Filters>(schema, storage)`.
 * 2. The last signature is the implementation signature. TypeScript doesn't
 *    expose it to callers; it only types the function body.
 *    `S & { [K in keyof T]: DataType<T[K]> }` lets the body index the schema
 *    with `string` keys (from `S`) and still know each field's value type
 *    (from `T`).
 */

/** Deserializes every schema field from `storage`. Storage keys that aren't in the schema are ignored. */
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
    // starts empty and gets every schema key below, so it's a full T at the end
    {} as T,
  );
}

/**
 * Serializes every schema field of `data`. Missing values (`null` /
 * `undefined`) become `undefined`, which backends leave out.
 */
// The schema-driven overload comes first so that `data` is checked against
// the schema instead of being the source of inference. With only the
// `SchemaFromData<T>` overload, `T` would be inferred from `data`, and a
// schema with nullable fields would be rejected (#25). That overload is kept
// for explicit type arguments: `serialize<Filters>(…)` fails the first
// overload's constraint and falls through to it.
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
