import type { DataTypeContext } from './emptyValues';

export interface ReadonlyStorage<Key = string> {
  get(key: Key): string | null;
}

export interface Storage<Key = string> extends ReadonlyStorage<Key> {
  save(data: object): void;
}

export type DataType<T, D = null> = {
  // `context` is passed by the hooks and helpers; custom data types may ignore it
  serialize(value: NonNullable<T>, context?: DataTypeContext): string;
  deserialize(
    serializedValue?: string | null | undefined,
    context?: DataTypeContext,
  ): T | D;
};

export type SchemaFromData<T extends object> = {
  [K in keyof T]: DataType<T[K], T[K]>;
};

export type InferFromSchema<S extends Record<string, DataType<any, unknown>>> =
  {
    [K in keyof S]: S[K] extends DataType<infer U, infer D> ? U | D : never;
  };
