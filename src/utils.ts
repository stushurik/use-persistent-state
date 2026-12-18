import {
  SchemaFromData,
  InferFromSchema,
  DataType,
  ReadonlyStorage,
  SetStateOptions,
  WriteOptions,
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
): T;
export function getValues<
  S extends Record<string, DataType<any>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(schema: S & { [K in keyof T]: DataType<T[K]> }, storage: ReadonlyStorage): T {
  const keys = Object.keys(schema);
  return keys.reduce(
    (acc, key) => ({
      ...acc,
      [key]: schema[key].deserialize(storage.get(key)),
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
  options?: WriteOptions,
): Record<keyof S, string | undefined>;
export function serialize<T extends object>(
  schema: SchemaFromData<T>,
  data: T,
  options?: WriteOptions,
): Record<keyof T, string | undefined>;
export function serialize<
  S extends Record<string, DataType<any>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(
  schema: S & { [K in keyof T]: DataType<T[K]> },
  data: T,
  options?: WriteOptions,
): Record<keyof T, string | undefined> {
  // what a missing field reads as; null for fields without a default.
  // `omitDefaults` is on unless it's explicitly `false`.
  const defaults =
    options?.omitDefaults !== false
      ? getValues<T>(schema, { get: () => null })
      : undefined;

  return Object.keys(schema).reduce((acc, key) => {
    const value = data[key];

    if (value === undefined || value === null) {
      return { ...acc, [key]: undefined };
    }

    const serialized = schema[key].serialize(value);
    const defaultValue = defaults?.[key];
    const isDefault =
      defaultValue !== undefined &&
      defaultValue !== null &&
      schema[key].serialize(defaultValue) === serialized;

    return { ...acc, [key]: isDefault ? undefined : serialized };
  }, {} as Record<keyof T, string | undefined>);
}

/**
 * The serialized fields an update changes, for the non-hook writers. With
 * `replace`, every schema field (missing ones are `undefined`, i.e. removed);
 * otherwise only the fields present in `data` with a value other than
 * `undefined`, so the caller keeps the stored values of the others.
 */
export function serializeUpdate<T extends object>(
  schema: SchemaFromData<T>,
  data: Partial<T>,
  options?: WriteOptions & SetStateOptions,
): Partial<Record<keyof T, string | undefined>> {
  const serialized = serialize<T>(schema, data as T, options);

  if (options?.replace) return serialized;

  return Object.fromEntries(
    Object.entries(serialized).filter(
      ([key]) => data[key as keyof T] !== undefined,
    ),
  ) as Partial<Record<keyof T, string | undefined>>;
}
