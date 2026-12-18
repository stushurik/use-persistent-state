/**
 * Read side of a storage backend. `get` returns the serialized value of one
 * schema field, or `null` if it has none.
 *
 * `Key` defaults to `string`. The hooks narrow it to the schema's field names
 * (see `usePersistentState`), so a custom storage gets a `get(key)` whose
 * `key` is typed as `'page' | 'filter'` rather than any string.
 */
export interface ReadonlyStorage<Key = string> {
  get(key: Key): string | null;
}

/**
 * A storage backend: per-field reads (`get`) and a write of all fields at once
 * (`save`). `save` receives the output of `serialize()`, i.e.
 * `Record<field, string | undefined>`. It's typed as `object` so that adapters
 * can declare a narrower parameter type: method parameters are checked
 * bivariantly, so `save(data: Record<string, string | undefined>)` is
 * accepted.
 */
export interface Storage<Key = string> extends ReadonlyStorage<Key> {
  save(data: object): void;
  /**
   * Optional. Calls `listener` whenever the stored data may have changed
   * (by this hook, another component, another tab, navigation, ...) and
   * returns a function that stops listening. With it, every hook using the
   * storage re-renders on outside changes. Without it, the hook re-reads the
   * storage when it re-renders for another reason, as in 2.x.
   */
  subscribe?(listener: () => void): () => void;
  /**
   * Optional. The value of a field during server-side rendering and
   * hydration. Defaults to `get`. Storages that the server can't read
   * (localStorage, ...) return `null`, so the client hydrates with the same
   * defaults the server rendered, and then shows the stored values.
   */
  getServerValue?(key: Key): string | null;
}

/**
 * How a single field is converted to and from a string.
 *
 * - `T`: the value type (`number` for `$Number`).
 * - `D`: the fallback returned when there is no stored value. It's `null` for
 *   data types created without `defaultValue` and `T` for those created with
 *   one, so `DataType<number, null>` describes a `number | null` field and
 *   `DataType<number, number>` a `number` field (see `createDataTypeCtr`).
 *
 * `serialize` takes `NonNullable<T>`: missing values (`null` / `undefined`)
 * are never passed to it, because `serialize()` in utils leaves them out.
 *
 * `context` is reserved for per-call settings passed by the hooks and helpers
 * (see {@link DataTypeContext}). It's empty for now, and data types may ignore
 * it.
 *
 * Both members use method syntax on purpose. Method parameters are checked
 * bivariantly, which is what lets a `DataType<string, null>` (from `$String()`)
 * be assigned where a `DataType<string | null, string | null>` is expected
 * (see `SchemaFromData`).
 */
/**
 * Options of a single update: `setState(update, options)` and the non-hook
 * writers (`persistSearchParams`, `persistToLocalStorage`, ...).
 */
export interface SetStateOptions {
  /**
   * Replace the state instead of merging the update into it: fields missing
   * from the update get their defaults (or `null`). Defaults to `false`, so a
   * missing (or `undefined`) field keeps its current value.
   */
  replace?: boolean;
}

/** How the hooks and helpers write to the storage. */
export interface WriteOptions {
  /**
   * Don't write fields whose value equals their default: they're removed from
   * the URL or left out of the stored object. Reading a missing field gives
   * the default, so the state is the same. Values are compared in their
   * serialized form. Defaults to `true`; pass `false` to write every field,
   * e.g. when something else reads the storage with different defaults.
   */
  omitDefaults?: boolean;
}

/**
 * Settings the hooks and helpers may pass to `DataType.serialize` /
 * `deserialize`. Currently empty: reserved for future options, so that adding
 * one doesn't change the `DataType` signature.
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface DataTypeContext {}

export type DataType<T, D = null> = {
  serialize(value: NonNullable<T>, context?: DataTypeContext): string;
  deserialize(
    serializedValue?: string | null | undefined,
    context?: DataTypeContext,
  ): T | D;
};

/**
 * Data shape → schema: the schema type that describes an existing data type.
 *
 * Every field `K` must be a `DataType<T[K], T[K]>`, i.e. the value **and**
 * the fallback must both fit `T[K]`. That's what makes nullability checkable:
 * - `{ q: string | null }` accepts `$String()` (`DataType<string, null>`),
 *   since `null` fits `string | null`;
 * - `{ q: string }` rejects `$String()`, since its fallback `null` doesn't fit
 *   `string`. A non-nullable field needs a `defaultValue`.
 *
 * It's a homomorphic mapped type (`[K in keyof T]`), so TypeScript can also run
 * it backwards: when a function takes `schema: SchemaFromData<T>`, `T` is
 * inferred from the schema object by "reverse mapping" each property. A field
 * typed `DataType<U, D>` is inferred as `U | D`. The hooks rely on this to
 * infer their state type (see `usePersistentState`).
 */
export type SchemaFromData<T extends object> = {
  [K in keyof T]: DataType<T[K], T[K]>;
};

/**
 * Schema → data shape: the value type a schema produces.
 *
 * For each field, `infer` extracts the value type `U` and the fallback `D`
 * from its `DataType` and returns `U | D`:
 * `{ page: $Number({ defaultValue: 1 }), filter: $String() }` gives
 * `{ page: number; filter: string | null }`.
 *
 * The `never` branch is unreachable, because the constraint already requires
 * every field to be a `DataType`. The constraint uses `unknown` as the
 * fallback so that any `D` is accepted.
 */
export type InferFromSchema<S extends Record<string, DataType<any, unknown>>> =
  {
    [K in keyof S]: S[K] extends DataType<infer U, infer D> ? U | D : never;
  };
