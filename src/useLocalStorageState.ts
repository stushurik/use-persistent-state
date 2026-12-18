import { DataType, SchemaFromData, InferFromSchema } from './types';
import { usePersistentState } from './usePersistentState';
import {
  getPersistedWebStorageValues,
  persistWebStorageValues,
  useWebStorageState,
  PersistWebStorageOptions,
  WebStorageOptions,
} from './webStorage';

type LocalStorageOptions = WebStorageOptions;
type PersistLocalStorageOptions = PersistWebStorageOptions;

/** Persists the state as one JSON object under `key` in localStorage. */
// `ReturnType<typeof usePersistentState<T>>` uses an instantiation expression
// (TS 4.7+): `usePersistentState<T>` fixes the hook's generic to this `T`, so
// the return type is exactly `[T, UpdateCallback<T>]` without exporting
// `UpdateCallback`. The implementation signature below uses the
// non-instantiated form; it isn't visible to callers.
export function useLocalStorageState<T extends object>(
  schema: SchemaFromData<T>,
  options: LocalStorageOptions,
): ReturnType<typeof usePersistentState<T>>;
export function useLocalStorageState<
  S extends Record<string, DataType<any, unknown>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(
  schema: S & { [K in keyof T]: DataType<T[K], unknown> },
  options: LocalStorageOptions,
): ReturnType<typeof usePersistentState> {
  return useWebStorageState('localStorage', schema, options);
}

export function getPersistedValues<T extends object>(
  schema: SchemaFromData<T>,
  options: LocalStorageOptions,
): T;
export function getPersistedValues<
  S extends Record<string, DataType<any>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(
  schema: S & { [K in keyof T]: DataType<T[K]> },
  options: LocalStorageOptions,
): T {
  return getPersistedWebStorageValues<T>('localStorage', schema, options);
}

// Schema-driven overload first, so that `data` is checked against the schema
// (see `serialize` in utils.ts for why the order matters).
export function persistValues<S extends Record<string, DataType<any, unknown>>>(
  schema: S,
  data: Partial<InferFromSchema<S>>,
  options: PersistLocalStorageOptions,
): void;
export function persistValues<T extends object>(
  schema: SchemaFromData<T>,
  data: Partial<T>,
  options: PersistLocalStorageOptions,
): void;
export function persistValues<
  S extends Record<string, DataType<any>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(
  schema: S & { [K in keyof T]: DataType<T[K]> },
  data: Partial<T>,
  options: PersistLocalStorageOptions,
): void {
  persistWebStorageValues<T>('localStorage', schema, data, options);
}
