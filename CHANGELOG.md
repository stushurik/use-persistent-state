# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased] - 3.0.0

### Changed

- **BREAKING:** `omitDefaults` is on by default: fields equal to their default aren't written (no `?page=1` in the URL, no default fields in the stored object). Reading a missing field gives the default, so the state is the same, but code outside the library that reads the URL or the storage sees fewer fields. Pass `omitDefaults: false` to keep writing them ([#49](https://github.com/stushurik/use-persistent-state/issues/49)).
- **BREAKING:** the URL history option of `useSearchParamsState` and `persistSearchParams` is renamed from `replace: true` to `history: 'replace'` (`'push'` is the default). Replace `{ replace: true }` with `{ history: 'replace' }`; TypeScript reports the old option. `replace` is reserved for replacing the state ([#65](https://github.com/stushurik/use-persistent-state/issues/65)).

- **BREAKING:** `setState` **merges** the update into the state: fields missing from the update (or `undefined`) keep their values instead of being reset to their defaults. Pass `{ replace: true }` as the second argument for the old behaviour: `setState(update, { replace: true })`. Code that relied on leaving fields out to reset them must add `{ replace: true }`; TypeScript can't detect this ([#48](https://github.com/stushurik/use-persistent-state/issues/48)).
- The non-hook writers (`persistSearchParams`, `persistToLocalStorage`, `persistToSessionStorage`) merge in the same way and take `replace: true`. Their `data` argument is now `Partial`, so existing calls with every field keep working unchanged. In localStorage and sessionStorage, fields that aren't in the schema are dropped from the stored object ([#48](https://github.com/stushurik/use-persistent-state/issues/48)).

- **BREAKING:** the hooks are built on `useSyncExternalStore`. **Hydration** renders the defaults (what the server rendered) and then the stored values, instead of the stored values with a hydration mismatch. Hooks using the **same storage share it**: a write from one component, or from the non-hook writers, updates the others (before, each hook kept its own copy). External changes show in one render instead of two ([#47](https://github.com/stushurik/use-persistent-state/issues/47)).

### Added

- `SetStateOptions` type (`{ replace?: boolean }`).
- Cross-tab sync for `useLocalStorageState`, through the `storage` event ([#47](https://github.com/stushurik/use-persistent-state/issues/47)).
- `Storage.subscribe` (optional): custom storages can report outside changes, so every hook using them re-renders. Storages without it work as before ([#47](https://github.com/stushurik/use-persistent-state/issues/47)).
- `Storage.getServerValue` (optional): the value of a field during server rendering and hydration; defaults to `get` ([#47](https://github.com/stushurik/use-persistent-state/issues/47)).

### Removed

- **BREAKING:** `useLocalStorageState.RESET_VALUE`, an undocumented property of the hook that set the object used when nothing is stored. Nothing stored always reads as the defaults now. To reset the state to the defaults, call `setState({}, { replace: true })` ([#62](https://github.com/stushurik/use-persistent-state/issues/62)).

## [2.0.0] - 2026-12-17

### Added

- `omitDefaults` option for all hooks, helpers and `serialize`: fields equal to their default aren't written (no `?page=1` in the URL). Off by default ([#50](https://github.com/stushurik/use-persistent-state/issues/50)).
- The hooks follow external storage changes: browser back/forward, a changed `key` in `useLocalStorageState`, and custom storages returning new values ([#6](https://github.com/stushurik/use-persistent-state/issues/6), [#7](https://github.com/stushurik/use-persistent-state/issues/7)).
- `$Enum(values, options?)` data type for a fixed set of strings, e.g. `sort=asc|desc`. The field type is the union of the values, and a value outside the list falls back ([#41](https://github.com/stushurik/use-persistent-state/issues/41)).
- `$Date` data type, stored as an ISO string or, with `format: 'timestamp'`, as milliseconds; both formats are read ([#42](https://github.com/stushurik/use-persistent-state/issues/42)).
- `$Json<T>` data type for small JSON values, with an optional `parse` to validate the parsed value (e.g. with a schema library) ([#42](https://github.com/stushurik/use-persistent-state/issues/42)).
- `useSessionStorageState`, `getPersistedSessionStorageValues` and `persistToSessionStorage`: the localStorage API backed by sessionStorage ([#43](https://github.com/stushurik/use-persistent-state/issues/43)).
- `version` and `migrate` options for localStorage and sessionStorage: the version is stored as `__v` next to the data, and data of another version is migrated once or ignored. Opt-in: without `version` the stored format is unchanged ([#44](https://github.com/stushurik/use-persistent-state/issues/44)).
- A guide to writing adapters for routers (with a Next.js App Router recipe): [docs/adapters.md](./docs/adapters.md) ([#45](https://github.com/stushurik/use-persistent-state/issues/45)).
- New exported types: `WriteOptions`, `Storage`, `ReadonlyStorage`, `DateOptions`, `JsonOptions`.

### Fixed

- `setState` no longer writes to the storage from inside a React state updater. Storages that update another component (such as React Router) no longer trigger "Cannot update a component while rendering a different component", and Strict Mode no longer saves twice ([#40](https://github.com/stushurik/use-persistent-state/pull/40)).

### Removed

- **BREAKING:** the `emptyValues` option and its deprecated `'legacy'` mode. The former `'preserve'` behaviour is now the only one: `''` and `[]` are stored and restored as values, and only a missing value gives the default or `null`. The deprecation warning is gone. Remove `emptyValues` from your calls. Data stored by 1.x in the legacy mode can read back differently; see [Upgrading from 1.x](./README.md#upgrading-from-1x).
- **BREAKING:** the `EmptyValues` and `EmptyValuesOption` types. `usePersistentState` no longer takes a third argument, and `getValues` / `serialize` no longer take an options argument.

### Changed

- `persistSearchParams` keeps query params that aren't in the schema, like `useSearchParamsState`. It used to replace the whole query string ([#11](https://github.com/stushurik/use-persistent-state/issues/11)).
- **BREAKING:** `DataTypeContext` is now an empty interface, reserved for future per-call settings. The hooks and helpers no longer pass a context to `DataType.serialize` / `deserialize`. Custom data types that read `context?.emptyValues` should drop that code.

## [1.1.0] - 2026-12-06

No breaking changes: existing code keeps working as before. The one visible difference is a one-time deprecation warning in development (see **Deprecated**).

### Added

- `emptyValues: 'legacy' | 'preserve'` option for all hooks and helpers. With `'preserve'`, empty values are kept instead of being treated as missing: `''` round-trips, `[]` and `['']` are stored as `'[]'` / `"['']"`, and the literal string `'null'` stays a string ([#12](https://github.com/stushurik/use-persistent-state/issues/12)). `usePersistentState` takes it as a new optional third argument.
- `$NumberArray` options `invalidItems: 'fallback' | 'skip'` and `parseItem` ([#20](https://github.com/stushurik/use-persistent-state/pull/20)).
- `DataType.serialize` / `deserialize` receive an optional `context` argument (`{ emptyValues }`). Existing custom data types don't need changes.
- New exported types: `NumberArrayOptions`, `EmptyValues`, `EmptyValuesOption`, `DataTypeContext`.

### Deprecated

- `emptyValues: 'legacy'`, which is still the default. Using it logs a one-time `console.warn` outside production (`NODE_ENV !== 'production'`). Pass `emptyValues: 'preserve'` to opt in to the new behaviour and silence the warning. The default will change to `'preserve'` in 2.0.0.

### Fixed

- `$NumberArray()` without `defaultValue` returned strings instead of numbers ([#2](https://github.com/stushurik/use-persistent-state/issues/2)).
- `null` values were written as the literal string `"null"` (`?filter=null`, `NaN` after a reload) ([#3](https://github.com/stushurik/use-persistent-state/issues/3)).
- Writing search params dropped `location.hash` and wiped `history.state`, which routers rely on ([#4](https://github.com/stushurik/use-persistent-state/issues/4)).
- Corrupted or unavailable localStorage crashed rendering. The hooks now fall back to defaults ([#5](https://github.com/stushurik/use-persistent-state/issues/5)).
- `setState` kept using the schema from the first render ([#8](https://github.com/stushurik/use-persistent-state/issues/8)).
- The hooks and helpers crashed during server-side rendering. On the server they now return defaults and don't write anything ([#9](https://github.com/stushurik/use-persistent-state/issues/9)).
- `$Number` / `$NumberArray` returned `NaN` for non-numeric input instead of the fallback ([#10](https://github.com/stushurik/use-persistent-state/issues/10)).
- TypeScript: `createDataTypeCtr` extra options (such as `$StringArray`'s `delimiter`) couldn't be passed without `defaultValue` ([#22](https://github.com/stushurik/use-persistent-state/issues/22)).
- TypeScript: `serialize`, `persistToLocalStorage` and `persistSearchParams` rejected schemas with nullable fields ([#25](https://github.com/stushurik/use-persistent-state/issues/25)).

### Changed

- No runtime dependencies: `lodash.pickby` was removed. The ES bundle shrank from 24 kB to about 8 kB (2.6 kB gzipped).
- The package is marked `sideEffects: false`, and the published tarball no longer contains test type declarations.
- The README was rewritten: correct export names, working examples, and documentation of the `setState` replace semantics, empty values and SSR.

## [1.0.0] - [1.0.6] - 2025-08-19 to 2026-03-10

Initial releases. See the [git history](https://github.com/stushurik/use-persistent-state/commits/v1.0.6) for details.

[1.1.0]: https://github.com/stushurik/use-persistent-state/compare/v1.0.6...v1.1.0
