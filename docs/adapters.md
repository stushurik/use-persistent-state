# Writing an adapter

`useSearchParamsState` writes to `window.history` directly. Frameworks with their own router (Next.js, React Router, TanStack Router, Remix, ...) expect URL changes to go through the router instead. Supporting each of them in the core would turn this library into a collection of framework integrations, so the core defines a small storage contract instead. An adapter is a few lines of code on top of it.

- **React Router:** use [`@sasha.p/react-router-persistent-state`](https://github.com/stushurik/react-router-persistent-state), which is built this way.
- **Next.js App Router:** see the [recipe](#nextjs-app-router) below.
- **Anything else:** follow the [contract](#the-storage-contract).

## The storage contract

`usePersistentState(schema, storage, options?)` takes a storage object:

```ts
import type { Storage } from '@sasha.p/use-persistent-state';

interface Storage<Key = string> {
  get(key: Key): string | null;
  save(data: object): void; // receives Record<field, string | undefined>
  subscribe?(listener: () => void): () => void; // optional
  getServerValue?(key: Key): string | null; // optional
}
```

The hook calls `get` and `save` like this:

|                         | When                                             | What it gets                                                  | What it must do                                                                              |
| ----------------------- | ------------------------------------------------ | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `get(field)`            | For every schema field, **on every render**      | A field name                                                  | Return the stored string, or `null` if the field is missing. `''` is a value, not "missing". |
| `save(data)`            | Once per `setState` call, in the event handler   | **All** schema fields, serialized; `undefined` means "remove" | Write them, so that the next `get` returns them.                                             |
| `subscribe(listener)`   | Once per mounted hook (optional)                 | A function to call on changes                                 | Call it whenever the data may have changed; return a function that stops listening.          |
| `getServerValue(field)` | During server rendering and hydration (optional) | A field name                                                  | Return what the server can read, or `null`. Defaults to `get`.                               |

Rules that keep an adapter correct:

1. **`get` must be cheap and pure.** It runs on every render. Read from data you already have (the router's current search params, a parsed object), not from a slow source.
2. **`get` doesn't need to be stable.** A new function on every render (`searchParams.get.bind(searchParams)`) is fine: the hook compares the _values_ it returns, so equal values cause no extra renders.
3. **Report outside changes.** Either implement `subscribe` (the hook re-reads the storage when you call the listener, in every component that uses it), or make sure the component re-renders when the storage changes: for URL state, the router's own hooks (`useSearchParams`, ...) already re-render on navigation, so a router adapter doesn't need `subscribe`. The hook re-reads when `get` starts returning different values.
4. **Keep what you don't own.** `save` gets only the schema's fields. Merge them into the current query string, don't replace it. Other components and `utm_*` params live there too.
5. **Remove `undefined` fields.** They're `null` values, defaults left out (`omitDefaults`, on by default), or fields being cleared.
6. **Don't write during render.** `save` is called from the event handler that called `setState`, so it may update router state.
7. **Server rendering.** If the server can't read the storage (it's in the browser), implement `getServerValue` returning `null`, so hydration matches the server's HTML. If it can (a router with the request's URL), leave it out: `get` is used on the server too.

Pass `WriteOptions` (`omitDefaults`) through as the third argument of `usePersistentState`, so your adapter supports the same options as the built-in hooks.

## A store with `subscribe`

An in-memory storage shared by every component that uses it. `subscribe` lets each hook re-render when another one writes:

```ts
import {
  usePersistentState,
  type Storage,
} from '@sasha.p/use-persistent-state';

const createMemoryStorage = (): Storage => {
  let data: Record<string, string | undefined> = {};
  const listeners = new Set<() => void>();

  return {
    get: (field) => data[field] ?? null,
    save: (next) => {
      data = next as typeof data;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
};

// module level: one store for the whole app
const wizardStorage = createMemoryStorage();

function StepTitle() {
  const [state] = usePersistentState(schema, wizardStorage); // follows writes from <WizardForm />
  // ...
}
```

## Next.js App Router

```tsx
'use client';

import {
  usePersistentState,
  type SchemaFromData,
  type WriteOptions,
} from '@sasha.p/use-persistent-state';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback } from 'react';

type Options = WriteOptions & {
  /** `'replace'` replaces the history entry instead of pushing a new one. */
  history?: 'push' | 'replace';
  /** Scroll to the top after the update (Next.js default: true). */
  scroll?: boolean;
};

// `SchemaFromData<T>` infers the state type `T` from the schema, as in the
// built-in hooks: `{ page: $Number({ defaultValue: 1 }) }` gives `{ page: number }`
export function useNextSearchParamsState<T extends object>(
  schema: SchemaFromData<T>,
  { history = 'push', scroll = false, ...writeOptions }: Options = {},
) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const save = useCallback(
    (data: Record<string, string | undefined>) => {
      // rule 4: start from the current query, change only the schema's fields
      const next = new URLSearchParams(window.location.search);

      for (const [key, value] of Object.entries(data)) {
        // rule 5: undefined removes the param
        if (value === undefined) next.delete(key);
        else next.set(key, value);
      }

      const query = next.toString();
      const url = query ? `${pathname}?${query}` : pathname;

      if (history === 'replace') router.replace(url, { scroll });
      else router.push(url, { scroll });
    },
    [router, pathname, history, scroll],
  );

  return usePersistentState(
    schema,
    { get: (key) => searchParams.get(key), save },
    writeOptions,
  );
}
```

Usage is the same as `useSearchParamsState`:

```tsx
const [state, setState] = useNextSearchParamsState(
  { page: $Number({ defaultValue: 1 }), query: $String() },
  { history: 'replace' },
);
```

Notes:

- **Suspense:** `useSearchParams()` in a statically rendered route needs a `<Suspense>` boundary above the component (see the Next.js docs on `useSearchParams`).
- **Server Components** can't use hooks. To read the same params on the server, use `getValues(schema, { get: (key) => params.get(key) })` with the `searchParams` prop.

## TanStack Router

TanStack Router has typed, validated search params built in (`validateSearch` on the route), and it stores them as JSON rather than plain strings. That covers most of what this library does for URL state, so in a TanStack Router app prefer its own API. You can still share a schema with it: `getValues(schema, { get })` and `serialize(schema, data)` convert between the schema's typed values and strings.
