# Persistent State Utilities

A tiny, **type-safe** toolkit for persisting React state to different backends using declarative schemas. Define how each field is serialized/deserialized once, and reuse the same schema with:

- **LocalStorage**
- **URL Search Params**
- **Custom storages**

Full TypeScript inference included.

---

## Features

- 🔒 **Type-safe schemas** with `DataType<T>` (serialize/deserialize per-field)
- 💾 **Multiple backends**: localStorage, URL query, or your own
- ⚛️ **React hooks**: `usePersistentState`, `useLocalStorageState`, `useSearchParamsState`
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
        onClick={() =>
          setState((prev) => ({ ...prev, darkMode: !prev.darkMode }))
        }
      >
        Toggle Dark Mode
      </button>
    </div>
  );
}
```

> ⚠️ `setState` **replaces** the state: fields you leave out are reset to their defaults.
> To change a single field, spread the previous state as shown above. See [Updating state](#updating-state).

---

## Core Concepts

### `DataType<T, D>`

Defines how a single field is persisted:

```ts
export type DataType<T, D = null> = {
  serialize(value: NonNullable<T>): string;
  deserialize(serializedValue?: string | null | undefined): T | D;
};
```

- `T` — runtime type you want to work with
- `D` — fallback type when there is no value (defaults to `null`)
- `deserialize` should return either a value of `T` or the fallback `D`

### Built-in data types

| Data type      | Value      | Stored as                     | Extra options                             |
| -------------- | ---------- | ----------------------------- | ----------------------------------------- |
| `$String`      | `string`   | the string itself             | —                                         |
| `$Number`      | `number`   | `String(value)`               | —                                         |
| `$Boolean`     | `boolean`  | `"true"` / `"false"`          | —                                         |
| `$StringArray` | `string[]` | items joined with a delimiter | `delimiter` (default `*___delimiter___*`) |
| `$NumberArray` | `number[]` | items joined with `,`         | —                                         |

Every data type can be created with or without a default value, and the type of the field follows:

```ts
const name = $String(); // string | null
const age = $Number({ defaultValue: 30 }); // number
const tags = $StringArray({ defaultValue: [], delimiter: ',' }); // string[]
```

- No options → the value is `null` when nothing is stored
- `{ defaultValue }` → the value is `defaultValue` when nothing is stored, and the field is non-nullable

Empty stored values (`''`) count as "nothing stored". So an empty string, and an empty array (stored as `''`), come back as the default or `null`.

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

All hooks return a `useState`-like tuple `[state, setState]`. The state is read from the storage when the component mounts. Every `setState` call writes the full state back to the storage.

### Updating state

`setState` accepts an object or a function of the previous state:

```ts
setState({ page: 2, filter: 'shoes' });
setState((prev) => ({ ...prev, page: prev.page + 1 }));
```

**Fields missing from the update are reset to their defaults** (or `null`), not kept:

```ts
// state: { page: 3, filter: 'shoes' }
setState({ page: 4 });
// state: { page: 4, filter: null }   ← filter was reset

setState((prev) => ({ ...prev, page: 4 }));
// state: { page: 4, filter: 'shoes' } ← filter was kept
```

So `setState({})` resets everything to defaults.

### `useLocalStorageState`

Persists the whole state as **one JSON object under one localStorage key**:

```ts
const schema = {
  theme: $String({ defaultValue: 'light' }),
  count: $Number({ defaultValue: 0 }),
};

const [state, setState] = useLocalStorageState(schema, { key: 'app-settings' });

state.theme; // "light"
setState((prev) => ({ ...prev, theme: 'dark' }));
// localStorage['app-settings'] === '{"theme":"dark","count":"0"}'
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
setState((prev) => ({ ...prev, page: 2 })); // URL becomes ?page=2
```

- Query params that aren't in the schema are kept.
- Empty values are removed from the URL.
- Each update **pushes** a new history entry by default. Pass `{ replace: true }` to replace the current entry instead:

```ts
const [state, setState] = useSearchParamsState(schema, { replace: true });
```

This hook works with `window.history` directly. **If your app uses React Router**, use [`@sasha.p/react-router-persistent-state`](https://github.com/stushurik/react-router-persistent-state) instead (see [Ecosystem](#ecosystem)).

### `usePersistentState`

The backend-agnostic hook that powers the others. Use it with your own storage (see [Custom storages](#custom-storages)):

```ts
const [state, setState] = usePersistentState(schema, storage);
```

---

## Non-hook Utilities

Read or write the same backends outside React, e.g. in loaders, event handlers or tests. The examples use this schema:

```ts
const schema = {
  page: $Number({ defaultValue: 1 }),
  filter: $String({ defaultValue: '' }),
};
```

### localStorage

```ts
import {
  getPersistedLocalStorageValues,
  persistToLocalStorage,
} from '@sasha.p/use-persistent-state';

const values = getPersistedLocalStorageValues(schema, { key: 'filters' });

persistToLocalStorage(schema, { page: 2, filter: 'shoes' }, { key: 'filters' });
```

### URL search params

```ts
import {
  getPersistedSearchParams,
  persistSearchParams,
} from '@sasha.p/use-persistent-state';

const values = getPersistedSearchParams(schema);

persistSearchParams(schema, { page: 2, filter: 'shoes' });
persistSearchParams(schema, { page: 2, filter: 'shoes' }, { replace: true });
```

Unlike `useSearchParamsState`, `persistSearchParams` replaces the **whole** query string with the schema's fields. Other query params are removed.

---

## Custom Storages

`usePersistentState` takes a storage object with two methods:

```ts
interface Storage {
  // the serialized value of one field, or null if there is none
  get(field: string): string | null;
  // all fields serialized; a field is undefined when it has no value
  save(data: Record<string, string | undefined>): void;
}
```

`get` is called **per field**, while `save` receives **all fields at once**. The two must agree on where data lives, so that what `save` writes, `get` can read back.

Example: a **sessionStorage** adapter that stores the state as one JSON object, like `useLocalStorageState`:

```ts
import { usePersistentState } from '@sasha.p/use-persistent-state';

const sessionStorageAdapter = (key: string) => ({
  get: (field: string): string | null =>
    JSON.parse(sessionStorage.getItem(key) ?? '{}')[field] ?? null,
  save: (data: Record<string, string | undefined>) =>
    sessionStorage.setItem(key, JSON.stringify(data)),
});

const storage = sessionStorageAdapter('wizard');

function Wizard() {
  const [state, setState] = usePersistentState(schema, storage);
  // ...
}
```

### Building blocks

`getValues(schema, { get })` and `serialize(schema, data)` are the functions the hooks use internally. They're exported for building your own non-hook helpers:

```ts
import { getValues, serialize } from '@sasha.p/use-persistent-state';

const values = getValues(schema, { get: (field) => myStore.read(field) });
const serialized = serialize(schema, values); // Record<field, string | undefined>
```

---

## Ecosystem

- [`@sasha.p/react-router-persistent-state`](https://github.com/stushurik/react-router-persistent-state) is a `useSearchParamsState` built on React Router's `useSearchParams`. It goes through the router (navigation, `NavigateOptions`) instead of writing to `window.history` directly, and works with the same schemas and data types.

---

## Limitations

Known limitations of the current version, each tracked in an issue:

- The state is read from the storage only on mount. Browser back/forward and changes of the `key` option aren't picked up ([#6](https://github.com/stushurik/use-persistent-state/issues/6), [#7](https://github.com/stushurik/use-persistent-state/issues/7)).
- Not SSR-safe: the hooks access `window` / `localStorage` during the first render ([#9](https://github.com/stushurik/use-persistent-state/issues/9)).
- There's no cross-tab synchronization for localStorage.
- Empty strings and empty arrays can't be told apart from "no value" ([#12](https://github.com/stushurik/use-persistent-state/issues/12)).
- TypeScript: `$StringArray`'s `delimiter` (and custom extra options) currently type-check only together with a `defaultValue` ([#22](https://github.com/stushurik/use-persistent-state/issues/22)).
- TypeScript: `persistToLocalStorage`, `persistSearchParams` and `serialize` reject schemas with nullable fields unless you pass the type explicitly, e.g. `persistSearchParams<InferFromSchema<typeof schema>>(schema, data)` ([#25](https://github.com/stushurik/use-persistent-state/issues/25)).

---

## License

[MIT](./LICENSE) © Oleksandr Poplavskyi
