import {
  $Boolean,
  $Enum,
  $Number,
  $String,
  $StringArray,
  useLocalStorageState,
  useSearchParamsState,
  useSessionStorageState,
} from '@sasha.p/use-persistent-state';
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

// One schema, used with every storage below. Each field's type is inferred:
// { query: string | null; sort: 'newest' | 'price'; page: number; ... }
const schema = {
  query: $String(),
  sort: $Enum(['newest', 'price'], { defaultValue: 'newest' }),
  page: $Number({ defaultValue: 1 }),
  tags: $StringArray({ defaultValue: [], delimiter: ',' }),
  inStock: $Boolean({ defaultValue: false }),
};

type Filters = {
  query: string | null;
  sort: 'newest' | 'price';
  page: number;
  tags: string[];
  inStock: boolean;
};
type SetFilters = (update: (prev: Filters) => Partial<Filters>) => void;

const TAGS = ['red', 'green', 'blue'];

function FiltersForm({
  state,
  setState,
}: {
  state: Filters;
  setState: SetFilters;
}) {
  return (
    <form onSubmit={(event) => event.preventDefault()}>
      <label>
        Search{' '}
        <input
          // '' is a value: clearing the input keeps `?query=` (see "Empty values")
          value={state.query ?? ''}
          placeholder="(null)"
          onChange={(event) =>
            setState((prev) => ({
              ...prev,
              query: event.target.value,
              page: 1,
            }))
          }
        />{' '}
        <button
          type="button"
          onClick={() => setState((prev) => ({ ...prev, query: null }))}
        >
          null
        </button>
      </label>
      <label>
        Sort{' '}
        <select
          value={state.sort}
          onChange={(event) =>
            setState((prev) => ({
              ...prev,
              sort: event.target.value as Filters['sort'],
            }))
          }
        >
          <option value="newest">newest</option>
          <option value="price">price</option>
        </select>
      </label>
      <fieldset>
        <legend>Tags</legend>
        {TAGS.map((tag) => (
          <label key={tag}>
            <input
              type="checkbox"
              checked={state.tags.includes(tag)}
              onChange={() =>
                setState((prev) => ({
                  ...prev,
                  tags: prev.tags.includes(tag)
                    ? prev.tags.filter((item) => item !== tag)
                    : [...prev.tags, tag],
                }))
              }
            />{' '}
            {tag}
          </label>
        ))}
      </fieldset>
      <label>
        <input
          type="checkbox"
          checked={state.inStock}
          onChange={(event) =>
            setState((prev) => ({ ...prev, inStock: event.target.checked }))
          }
        />{' '}
        In stock only
      </label>
      <p>
        <button
          type="button"
          disabled={state.page <= 1}
          onClick={() => setState((prev) => ({ ...prev, page: prev.page - 1 }))}
        >
          ‹
        </button>{' '}
        Page {state.page}{' '}
        <button
          type="button"
          onClick={() => setState((prev) => ({ ...prev, page: prev.page + 1 }))}
        >
          ›
        </button>
      </p>
      <pre>{JSON.stringify(state, null, 2)}</pre>
    </form>
  );
}

/** Re-renders on every history change, to show the raw URL. */
function useLocationSearch() {
  const [search, setSearch] = useState(window.location.search);

  useEffect(() => {
    const update = () => setSearch(window.location.search);
    const { pushState, replaceState } = window.history;
    window.history.pushState = (...args) => {
      pushState.apply(window.history, args);
      update();
    };
    window.history.replaceState = (...args) => {
      replaceState.apply(window.history, args);
      update();
    };
    window.addEventListener('popstate', update);
    return () => {
      window.history.pushState = pushState;
      window.history.replaceState = replaceState;
      window.removeEventListener('popstate', update);
    };
  }, []);

  return search;
}

function UrlPanel() {
  // omitDefaults: fields equal to their default are left out of the URL
  const [state, setState] = useSearchParamsState(schema, {
    omitDefaults: true,
  });
  const search = useLocationSearch();

  return (
    <section>
      <h2>URL</h2>
      <p>
        Every change is a history entry: use back/forward.{' '}
        <code>{search || '(empty)'}</code>
      </p>
      <FiltersForm state={state} setState={setState} />
    </section>
  );
}

function LocalStoragePanel() {
  const [state, setState] = useLocalStorageState(schema, {
    key: 'demo-filters',
    version: 1,
  });

  return (
    <section>
      <h2>localStorage</h2>
      <p>
        Survives a reload and is shared by all tabs (read when a tab loads).
      </p>
      <FiltersForm state={state} setState={setState} />
      <code>{localStorage.getItem('demo-filters') ?? '(nothing stored)'}</code>
    </section>
  );
}

function SessionStoragePanel() {
  const [state, setState] = useSessionStorageState(schema, {
    key: 'demo-filters',
  });

  return (
    <section>
      <h2>sessionStorage</h2>
      <p>Survives a reload, separate per tab.</p>
      <FiltersForm state={state} setState={setState} />
      <code>
        {sessionStorage.getItem('demo-filters') ?? '(nothing stored)'}
      </code>
    </section>
  );
}

function App() {
  return (
    <main
      style={{
        fontFamily: 'system-ui',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: 24,
      }}
    >
      <h1 style={{ gridColumn: '1 / -1' }}>
        use-persistent-state: one schema, three storages
      </h1>
      <UrlPanel />
      <LocalStoragePanel />
      <SessionStoragePanel />
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
