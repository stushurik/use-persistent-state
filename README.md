# Persistent State Utilities

A tiny, **type-safe** toolkit for persisting React state to different backends using declarative schemas. Define how each field is serialized/deserialized once, and reuse the same schema with:

- **URL Search Params**
- **localStorage** and **sessionStorage**
- **Custom storages**

Full TypeScript inference included.

**[Live demo](https://stackblitz.com/github/stushurik/use-persistent-state/tree/main/examples/demo)**: one schema with the URL, localStorage and sessionStorage side by side. See also [Recipes](#recipes) and [Comparison](#comparison).

---

## Features

- 🔒 **Type-safe schemas** with `DataType<T>` (serialize/deserialize per-field)
- 💾 **Multiple backends**: localStorage, sessionStorage, URL query, or your own
- ⚛️ **React hooks**: `usePersistentState`, `useLocalStorageState`, `useSessionStorageState`, `useSearchParamsState`
- 🧩 **Default values** supported per-field
- 📦 **Utility fns** for direct read/write without hooks

---

## Installation

```bash
npm i @sasha.p/use-persistent-state
```

Requires React 18.2 or newer.

---

## Quick start

```tsx
import {
  $Boolean,
  $String,
  useLocalStorageState,
} from '@sasha.p/use-persistent-state';

const schema = {
  username: $String({ defaultValue: 'Anonymous' }),
  darkMode: $Boolean({ defaultValue: false }),
};

function App() {
  const [state, setState] = useLocalStorageState(schema, { key: 'settings' });

  return (
    <div>
      <p>Hello, {state.username}</p>
      <button
        onClick={() => setState((prev) => ({ darkMode: !prev.darkMode }))}
      >
        Toggle Dark Mode
      </button>
    </div>
  );
}
```

`setState` **merges** the update into the state, like a class component's `setState`: fields you leave out keep their values. See [Updating state](#updating-state).

---

## Core Concepts

### `DataType<T, D>`

Defines how a single field is persisted:

```ts
export type DataType<T, D = null> = {
  serialize(value: NonNullable<T>, context?: DataTypeContext): string;
  deserialize(
    serializedValue?: string | null | undefined,
    context?: DataTypeContext,
  ): T | D;
};
```

- `T` — runtime type you want to work with
- `D` — fallback type when there is no value (defaults to `null`)
- `deserialize` should return either a value of `T` or the fallback `D`
- `context` — reserved for future per-call settings (`DataTypeContext`, currently empty). Custom data types may ignore it.

### Built-in data types

| Data type      | Value                     | Stored as                     | Extra options                             |
| -------------- | ------------------------- | ----------------------------- | ----------------------------------------- |
| `$String`      | `string`                  | the string itself             | —                                         |
| `$Number`      | `number`                  | `String(value)`               | —                                         |
| `$Boolean`     | `boolean`                 | `"true"` / `"false"`          | —                                         |
| `$StringArray` | `string[]`                | items joined with a delimiter | `delimiter` (default `*___delimiter___*`) |
| `$NumberArray` | `number[]`                | items joined with `,`         | `invalidItems`, `parseItem`               |
| `$Enum`        | one of the listed strings | the string itself             | the list of values (first argument)       |
| `$Date`        | `Date`                    | ISO string (`toISOString()`)  | `format: 'timestamp'` (ms since epoch)    |
| `$Json`        | any JSON value (`T`)      | `JSON.stringify(value)`       | `parse` (validate the parsed value)       |

Every data type can be created with or without a default value, and the type of the field follows:

```ts
const name = $String(); // string | null
const age = $Number({ defaultValue: 30 }); // number
const tags = $StringArray({ defaultValue: [], delimiter: ',' }); // string[]
const ids = $StringArray({ delimiter: ',' }); // string[] | null
```

- No `defaultValue` → the value is `null` when nothing is stored
- `{ defaultValue }` → the value is `defaultValue` when nothing is stored, and the field is non-nullable

Invalid stored values fall back the same way. For example, `$Number` reads `?page=abc` as the default (or `null`), not `NaN`. Parsing stays lenient: `'12abc'` reads as `12`.

`$NumberArray` options:

```ts
$NumberArray({
  defaultValue: [],
  // 'fallback' (default): if any item is not a number, the whole value falls back
  // 'skip': invalid items are dropped; falls back only if no valid item is left
  invalidItems: 'skip',
  // parses one item; return NaN for invalid input (default: parseFloat)
  parseItem: (item) => parseInt(item, 16),
});
```

`$Enum` limits a field to a fixed set of strings. The value type is the union of the values, and a stored value outside the list falls back to the default (or `null`):

```ts
const sort = $Enum(['asc', 'desc'], { defaultValue: 'asc' }); // 'asc' | 'desc'
const view = $Enum(['grid', 'list']); // 'grid' | 'list' | null

sort.deserialize('up'); // 'asc'
```

`$Date` and `$Json` fall back to the default (or `null`) for values they can't read. `$Date` reads both formats, whichever it writes: an all-digits value is a timestamp, anything else is parsed by `new Date()`. `$Json` is meant for small values, since URLs and localStorage have size limits. Its `T` comes from a type argument, `defaultValue` or `parse`. `parse` lets you validate the parsed data with any schema library: throw to reject it.

```ts
const from = $Date(); // Date | null, stored as '2026-12-06T10:30:00.000Z'
const to = $Date({ format: 'timestamp' }); // stored as '1796553000000': shorter in URLs
const filter = $Json<Filter>({ defaultValue: { status: 'open' } }); // Filter
const checked = $Json({ parse: (value) => FilterSchema.parse(value) }); // T from parse, or null
```

Empty values (`''`, `[]`) are values, not "nothing stored" (see [Empty values](#empty-values)).

### Custom data types

Build your own with `createDataTypeCtr`. It gives your type the same "with or without `defaultValue`" typing as the built-in ones:

```ts
import { createDataTypeCtr } from '@sasha.p/use-persistent-state';

export const $Date = createDataTypeCtr<Date>((options) => ({
  serialize: (value) => value.toISOString(),
  deserialize: (serializedValue) =>
    serializedValue ? new Date(serializedValue) : options?.defaultValue ?? null,
}));

const createdAt = $Date(); // Date | null
const since = $Date({ defaultValue: new Date(0) }); // Date
```

A second type parameter declares extra options, passed to your implementation together with `defaultValue`:

```ts
const $Prefixed = createDataTypeCtr<string, { prefix: string }>((options) => ({
  serialize: (value) => `${options?.prefix}${value}`,
  deserialize: (serializedValue) =>
    serializedValue?.slice(options?.prefix.length) ??
    options?.defaultValue ??
    null,
}));
```

---

## Schema

Schemas describe the shape of your persistent state:

```ts
const schema = {
  name: $String({ defaultValue: 'Guest' }),
  age: $Number(),
  tags: $StringArray({ defaultValue: [] }),
};
```

This produces a fully typed object when loaded: `{ name: string; age: number | null; tags: string[] }`.

To get that type, use `InferFromSchema`:

```ts
import type { InferFromSchema } from '@sasha.p/use-persistent-state';

type Settings = InferFromSchema<typeof schema>;
```

To type a schema from an existing type instead, use `SchemaFromData`:

```ts
import type { SchemaFromData } from '@sasha.p/use-persistent-state';

type Filters = { page: number; query: string };

const filtersSchema: SchemaFromData<Filters> = {
  page: $Number({ defaultValue: 1 }),
  query: $String({ defaultValue: '' }),
};
```

---

## React Hooks

All hooks return a `useState`-like tuple `[state, setState]`. The state is read from the storage when the component mounts, and re-read whenever the storage changes from outside (browser back/forward, a different `key`, a custom storage returning new values). Every `setState` call writes the full state back to the storage.

If the storage can't be read (corrupted JSON in localStorage, storage disabled, quota exceeded), the hooks fall back to defaults and keep working with the in-memory state.

### Updating state

`setState` accepts an object or a function of the previous state, and **merges** the result into the state:

```ts
// state: { page: 3, filter: 'shoes' }
setState({ page: 4 });
// state: { page: 4, filter: 'shoes' }  ← filter was kept

setState((prev) => ({ page: prev.page + 1 }));
// state: { page: 5, filter: 'shoes' }
```

- A field that's missing or `undefined` keeps its value.
- `null` clears a field: it's removed from the storage and reads as `null` (only fields without a default accept `null`).

Pass `{ replace: true }` to **replace** the state instead: fields missing from the update get their defaults (or `null`):

```ts
setState({ page: 4 }, { replace: true });
// state: { page: 4, filter: null }  ← filter was reset

setState({}, { replace: true }); // everything back to the defaults
```

### `useLocalStorageState`

Persists the whole state as **one JSON object under one localStorage key**:

```ts
const schema = {
  theme: $String({ defaultValue: 'light' }),
  count: $Number({ defaultValue: 0 }),
};

const [state, setState] = useLocalStorageState(schema, { key: 'app-settings' });

state.theme; // "light"
setState({ theme: 'dark' });
// localStorage['app-settings'] === '{"theme":"dark"}' (count 0 is the default)
```

### Versioning stored data

Stored data outlives app releases. When the schema changes (a field is renamed, a `$String` becomes an `$Enum`), pass a `version` and, optionally, a `migrate` function:

```ts
const [state, setState] = useLocalStorageState(schema, {
  key: 'filters',
  version: 2,
  // gets the stored (serialized) fields and their version, returns the fields for the current version
  migrate: ({ search, ...fields }, storedVersion) =>
    storedVersion < 2 ? { ...fields, query: search } : fields,
});
// localStorage['filters'] === '{"__v":2,"query":"shoes","page":"3"}'
```

- The version is stored as `__v` next to the fields, so `__v` can't be a schema field. Data stored without a version counts as version `0`.
- A migration runs on the first read, and its result is written back with the current version, so it runs once.
- Without `migrate`, or if `migrate` throws, data of another version (or with a corrupted `__v`) is ignored and the defaults are used.
- Without `version`, the stored format is unchanged.
- It works the same in `useSessionStorageState` and the non-hook helpers. URL params aren't versioned.

### `useSessionStorageState`

The same as `useLocalStorageState`, backed by **sessionStorage**: the data lives as long as the browser tab and is separate per tab. Good for wizards and per-tab drafts.

```ts
const [state, setState] = useSessionStorageState(schema, { key: 'checkout' });
```

### `useSearchParamsState`

Persists **each field as its own URL query param**:

```ts
const schema = {
  page: $Number({ defaultValue: 1 }),
  filter: $String(),
};

const [state, setState] = useSearchParamsState(schema);

state.page; // 1, or 3 for ?page=3
setState({ page: 2 }); // URL becomes ?page=2
```

- Query params that aren't in the schema are kept, as are the URL hash and `history.state`.
- Missing (`null`) values are removed from the URL; `''` is kept (`?query=`).
- Each update **pushes** a new history entry by default. Pass `{ history: 'replace' }` to replace the current entry instead:

```ts
const [state, setState] = useSearchParamsState(schema, { history: 'replace' });
```

This hook works with `window.history` directly. **If your app uses React Router**, use [`@sasha.p/react-router-persistent-state`](https://github.com/stushurik/react-router-persistent-state) instead (see [Ecosystem](#ecosystem)).

### `usePersistentState`

The backend-agnostic hook that powers the others. Use it with your own storage (see [Custom storages](#custom-storages)):

```ts
const [state, setState] = usePersistentState(schema, storage);
```

### Leaving defaults out of the storage

Fields that equal their default aren't written: they're removed from the URL or left out of the stored object, so a list at its default state has a clean URL (no `?page=1`). Reading a missing field gives the default, so the state is the same.

```ts
const [state, setState] = useSearchParamsState(schema);

setState({ page: 2 }); // ?page=2
setState({ page: 1 }); // page=1 is the default: the param is removed
```

Pass `omitDefaults: false` to write every field, e.g. when a server or analytics reads the URL with different defaults:

```ts
useSearchParamsState(schema, { omitDefaults: false }); // ?page=1
```

The option is available on every hook (`usePersistentState` takes it as the third argument) and every non-hook helper, including `serialize`. Values are compared in their serialized form, so it also works for arrays and custom data types. Fields without a default are always written.

---

## Non-hook Utilities

Read or write the same backends outside React, e.g. in loaders, event handlers or tests. The writers work like `setState`: they **merge** the given fields into what's stored, and take `replace: true` to replace it. The examples use this schema:

```ts
const schema = {
  page: $Number({ defaultValue: 1 }),
  filter: $String(),
};
```

### localStorage and sessionStorage

```ts
import {
  getPersistedLocalStorageValues,
  persistToLocalStorage,
} from '@sasha.p/use-persistent-state';

const values = getPersistedLocalStorageValues(schema, { key: 'filters' });

persistToLocalStorage(schema, { page: 2, filter: 'shoes' }, { key: 'filters' });
```

`getPersistedSessionStorageValues` and `persistToSessionStorage` do the same with sessionStorage.

### URL search params

```ts
import {
  getPersistedSearchParams,
  persistSearchParams,
} from '@sasha.p/use-persistent-state';

const values = getPersistedSearchParams(schema);

persistSearchParams(schema, { page: 2, filter: 'shoes' });
persistSearchParams(
  schema,
  { page: 2, filter: 'shoes' },
  { history: 'replace' },
);
```

Like `useSearchParamsState`, `persistSearchParams` changes only the schema's fields: query params that aren't in the schema are kept, and fields that are `null` are removed.

---

## Custom Storages

`usePersistentState` takes a storage object with two required and two optional methods:

```ts
interface Storage {
  // the serialized value of one field, or null if there is none
  get(field: string): string | null;
  // all fields serialized; a field is undefined when it has no value
  save(data: Record<string, string | undefined>): void;
  // optional: call `listener` on every change; return an unsubscribe function
  subscribe?(listener: () => void): () => void;
  // optional: the value during server rendering and hydration (default: get)
  getServerValue?(field: string): string | null;
}
```

`get` is called **per field**, while `save` receives **all fields at once**. The two must agree on where data lives, so that what `save` writes, `get` can read back.

`get` is called for every field on **every render**, so the hook notices when the storage changes from outside. Keep it cheap: read from memory or from a parsed snapshot, not from a slow source.

With **`subscribe`**, the hook follows the storage like any external store (it's built on `useSyncExternalStore`): every component using the storage re-renders when it changes, whoever changed it. Without it, the hook re-reads the storage only when the component re-renders for another reason. **`getServerValue`** is for storages the server can't read, such as the browser's storage: return `null`, and the client hydrates with the same defaults the server rendered, then shows the stored values.

The `Storage` and `ReadonlyStorage` types are exported for typing your own storages. To connect a router (Next.js, TanStack Router, ...), see **[Writing an adapter](docs/adapters.md)**: the full contract and a Next.js App Router recipe.

Example: an **in-memory** storage. The state survives unmounting and remounting a component (e.g. switching tabs in the UI), but not a page reload. Without `subscribe`, two components using it don't see each other's writes (see [a store with `subscribe`](docs/adapters.md#a-store-with-subscribe)):

```ts
import { usePersistentState } from '@sasha.p/use-persistent-state';

const memory = new Map<string, Record<string, string | undefined>>();

const memoryStorage = (key: string) => ({
  get: (field: string): string | null => memory.get(key)?.[field] ?? null,
  save: (data: Record<string, string | undefined>) => {
    memory.set(key, data);
  },
});

const storage = memoryStorage('wizard');

function Wizard() {
  const [state, setState] = usePersistentState(schema, storage);
  // ...
}
```

### Building blocks

`getValues(schema, { get }, options?)` and `serialize(schema, data, options?)` are the functions the hooks use internally. They're exported for building your own non-hook helpers:

```ts
import { getValues, serialize } from '@sasha.p/use-persistent-state';

const values = getValues(schema, { get: (field) => myStore.read(field) });
const serialized = serialize(schema, values); // Record<field, string | undefined>
```

---

## Empty values

Empty values are values: `''` and `[]` are stored and read back as they are. Only a **missing** value gives the default (or `null`).

| Data type             | Value    | Stored as | Read back as                     |
| --------------------- | -------- | --------- | -------------------------------- |
| `$String`             | `''`     | `''`      | `''`                             |
| `$String`             | `'null'` | `'null'`  | `'null'`                         |
| `$StringArray`        | `[]`     | `'[]'`    | `[]`                             |
| `$StringArray`        | `['']`   | `"['']"`  | `['']`                           |
| `$NumberArray`        | `[]`     | `'[]'`    | `[]`                             |
| `$Number`, `$Boolean` | —        | —         | `''` gives the default or `null` |

- Arrays whose joined value would look like `'[]'` / `"['']"`, or would start with `\`, are escaped with a leading `\`, so they round-trip too.
- `''` stored for an array (how 1.x stored `[]` by default) is read as `[]`.

### Upgrading from 1.x

Version 2 removes the `emptyValues` option: its `'preserve'` mode is now the only behaviour. Remove `emptyValues: 'preserve'` from your calls. If you relied on the old default (`'legacy'`), data already stored by 1.x reads back differently:

- `''` for `$String` is now `''`, not the default or `null`. For example, `?query=` gives `query: ''`.
- `'null'` for `$String` is now the string `'null'`. Versions before 1.1 wrote `null` as `"null"` (`?filter=null`), so such old URLs and storage entries now read as `'null'`.
- Arrays: a first item starting with `\` loses that backslash, and the single-item array `['[]']` reads back as `[]`.
- `''` is written to the URL (`?query=`) instead of being removed.

---

## Server-side rendering

The hooks don't access `window` or `localStorage` on the server: they render with defaults, getters return defaults, and writers do nothing. On the client, **hydration renders the same defaults**, so there's no hydration mismatch, and React then re-renders with the stored values (from the URL, localStorage or sessionStorage).

A custom storage that the server can read (e.g. a router adapter with the request's URL) renders its real values on the server; see `getServerValue` in [Custom Storages](#custom-storages).

---

## Recipes

### Pagination and filters in the URL

Shareable, bookmarkable, and back/forward-friendly. Defaults aren't written, so the URL stays short (no `?page=1`):

```tsx
const filtersSchema = {
  query: $String(),
  sort: $Enum(['newest', 'price'], { defaultValue: 'newest' }),
  page: $Number({ defaultValue: 1 }),
  tags: $StringArray({ defaultValue: [], delimiter: ',' }),
};

function ProductList() {
  const [filters, setFilters] = useSearchParamsState(filtersSchema);

  // a new search starts from the first page
  const search = (query: string) => setFilters({ query, page: 1 });

  // ...fetch with `filters`, e.g. `?query=shoes&sort=price&page=2`
}
```

### User settings in localStorage

Survive reloads; `version` lets you change the schema later without breaking stored data (see [Versioning stored data](#versioning-stored-data)):

```tsx
const settingsSchema = {
  theme: $Enum(['light', 'dark', 'system'], { defaultValue: 'system' }),
  pageSize: $Number({ defaultValue: 20 }),
};

function SettingsForm() {
  const [settings, setSettings] = useLocalStorageState(settingsSchema, {
    key: 'settings',
    version: 1,
  });

  const toggleDark = () =>
    setSettings((prev) => ({
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));

  // ...
}
```

### A multi-step form in sessionStorage

The progress survives a reload but stays in its tab, and two tabs can fill in two forms:

```tsx
const wizardSchema = {
  step: $Number({ defaultValue: 1 }),
  email: $String(),
  plan: $Enum(['free', 'pro']),
  acceptedAt: $Date(),
};

function SignupWizard() {
  const [form, setForm] = useSessionStorageState(wizardSchema, {
    key: 'signup',
  });

  const next = () => setForm((prev) => ({ step: prev.step + 1 }));
  // the defaults: step 1, everything else null
  const reset = () => setForm({}, { replace: true });

  // ...
}
```

---

## Comparison

Libraries that solve parts of the same problem, as documented in December 2026. Choose by where the state lives and how much else you need:

|                                  | use-persistent-state                                                                                                                      | [nuqs](https://nuqs.dev)                                   | [use-local-storage-state](https://github.com/astoilkov/use-local-storage-state) | [zustand `persist`](https://zustand.docs.pmnd.rs/) |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------- |
| What it persists                 | one component's state                                                                                                                     | one URL query param per hook (or a group)                  | one value per key                                                               | a global store                                     |
| URL query                        | ✅                                                                                                                                        | ✅                                                         | —                                                                               | via a custom storage                               |
| localStorage / sessionStorage    | ✅ / ✅                                                                                                                                   | —                                                          | ✅ / separate package                                                           | ✅ / ✅                                            |
| Custom storages                  | ✅ `{ get, save }`                                                                                                                        | custom router adapters                                     | —                                                                               | ✅, also async                                     |
| Same schema for every storage    | ✅                                                                                                                                        | —                                                          | —                                                                               | —                                                  |
| Typed parsers                    | ✅ string, number, boolean, arrays, enum, date, JSON                                                                                      | ✅ more built in (integer, float, hex, literals, ...)      | JSON serializer (configurable)                                                  | JSON (configurable)                                |
| Router integration               | `window.history`; [React Router companion](https://github.com/stushurik/react-router-persistent-state); [adapter guide](docs/adapters.md) | adapters for Next.js, React Router, Remix, TanStack Router | —                                                                               | —                                                  |
| Server-side helpers              | defaults on the server, hydration without a mismatch                                                                                      | ✅ search params cache and loaders for Server Components   | `defaultServerValue`                                                            | `skipHydration`                                    |
| Cross-tab sync                   | ✅                                                                                                                                        | —                                                          | ✅                                                                              | —                                                  |
| Versioning / migration           | ✅ localStorage, sessionStorage                                                                                                           | —                                                          | —                                                                               | ✅                                                 |
| Batching / throttled URL updates | —                                                                                                                                         | ✅                                                         | —                                                                               | —                                                  |

When to choose which:

- **URL state in a Next.js app**, with Server Components reading the same params: **nuqs**. Its adapters and server cache are more complete than this library's [adapter recipe](docs/adapters.md).
- **A single value in localStorage**, synced across tabs: **use-local-storage-state**.
- **App-wide state** that's shared by many components and also persisted: **zustand** with `persist`.
- **A component's state as a typed object**, with the **same schema for the URL, localStorage or sessionStorage**, no provider, and no other dependencies: **this library**.

---

## Ecosystem

- [`@sasha.p/react-router-persistent-state`](https://github.com/stushurik/react-router-persistent-state) is a `useSearchParamsState` built on React Router's `useSearchParams`. It goes through the router (navigation, `NavigateOptions`) instead of writing to `window.history` directly, and works with the same schemas and data types.
- Other routers: see [Writing an adapter](docs/adapters.md), with a Next.js App Router recipe.

---

## Sharing state between components and tabs

The built-in hooks share their storage: two components with `useLocalStorageState(schema, { key: 'settings' })`, or two `useSearchParamsState` hooks, always show the same values, and the non-hook writers (`persistToLocalStorage`, `persistSearchParams`, ...) update mounted hooks too. localStorage changes made in **other tabs** are picked up as well (through the `storage` event). sessionStorage is per tab by design.

---

## License

[MIT](./LICENSE) © Oleksandr Poplavskyi
