import { DataType, SchemaFromData, InferFromSchema } from './types';
import { usePersistentState } from './usePersistentState';
import {
  getPersistedWebStorageValues,
  persistWebStorageValues,
  useWebStorageState,
  PersistWebStorageOptions,
  WebStorageOptions,
} from './webStorage';

type SessionStorageOptions = WebStorageOptions;
type PersistSessionStorageOptions = PersistWebStorageOptions;

/**
 * Persists the state as one JSON object under `key` in sessionStorage: kept
 * for the browser tab's lifetime, separate per tab. Same API as
 * `useLocalStorageState`.
 */
// Same typing as `useLocalStorageState` (see the notes there).
export function useSessionStorageState<T extends object>(
  schema: SchemaFromData<T>,
  options: SessionStorageOptions,
): ReturnType<typeof usePersistentState<T>>;
export function useSessionStorageState<
  S extends Record<string, DataType<any, unknown>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(
  schema: S & { [K in keyof T]: DataType<T[K], unknown> },
  options: SessionStorageOptions,
): ReturnType<typeof usePersistentState> {
  return useWebStorageState('sessionStorage', schema, options);
}

export function getPersistedValues<T extends object>(
  schema: SchemaFromData<T>,
  options: SessionStorageOptions,
): T;
export function getPersistedValues<
  S extends Record<string, DataType<any>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(
  schema: S & { [K in keyof T]: DataType<T[K]> },
  options: SessionStorageOptions,
): T {
  return getPersistedWebStorageValues<T>('sessionStorage', schema, options);
}

// Schema-driven overload first, so that `data` is checked against the schema
// (see `serialize` in utils.ts for why the order matters).
export function persistValues<S extends Record<string, DataType<any, unknown>>>(
  schema: S,
  data: Partial<InferFromSchema<S>>,
  options: PersistSessionStorageOptions,
): void;
export function persistValues<T extends object>(
  schema: SchemaFromData<T>,
  data: Partial<T>,
  options: PersistSessionStorageOptions,
): void;
export function persistValues<
  S extends Record<string, DataType<any>>,
  T extends InferFromSchema<S> = InferFromSchema<S>,
>(
  schema: S & { [K in keyof T]: DataType<T[K]> },
  data: Partial<T>,
  options: PersistSessionStorageOptions,
): void {
  persistWebStorageValues<T>('sessionStorage', schema, data, options);
}
