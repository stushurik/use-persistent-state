/**
 * Guards against extra renders. The state must be re-read only when the stored
 * data really changes: a storage `get` that is a new function on every render
 * (e.g. `searchParams.get.bind(searchParams)`) or returns equal values must
 * not cause renders, and the hook's own writes must not be read back.
 *
 * Counts are render calls of the component, including renders React discards
 * (setState during render).
 */
import { act, render } from '@testing-library/react';
import { useState } from 'react';

import { $Number, $String } from './dataTypes';
import { useLocalStorageState } from './useLocalStorageState';
import { usePersistentState } from './usePersistentState';
import { useSearchParamsState } from './useSearchParamsState';

const schema = { page: $Number({ defaultValue: 1 }), q: $String() };
type State = { page: number; q: string | null };
type SetState = (update: Partial<State>) => void;

/** Records the state of every render of the component under test. */
const createRecorder = () => {
  const states: State[] = [];

  return {
    states,
    record: (state: State) => states.push(state),
    /** Renders since `since`, and the state of the last render. */
    since: (since: number) => ({
      renders: states.length - since,
      last: states[states.length - 1],
    }),
  };
};

const navigate = (url: string) =>
  act(() => {
    window.history.pushState(null, '', url);
    window.dispatchEvent(new PopStateEvent('popstate'));
  });

describe('render counts', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/list?page=3');
    localStorage.clear();
  });

  describe('useSearchParamsState', () => {
    const renderHookComponent = () => {
      const recorder = createRecorder();
      const api: { setState?: SetState } = {};

      function Component() {
        const [state, setState] = useSearchParamsState(schema);
        api.setState = setState;
        recorder.record(state);
        return null;
      }

      render(<Component />);

      return {
        recorder,
        setState: (update: Partial<State>) => api.setState!(update),
      };
    };

    it('should render once for its own update', () => {
      const { recorder, setState } = renderHookComponent();
      const start = recorder.states.length;

      act(() => setState({ page: 4 }));

      expect(recorder.since(start)).toEqual({
        renders: 1,
        last: { page: 4, q: null },
      });
    });

    it('should keep the state object when a param outside the schema changes', () => {
      const { recorder } = renderHookComponent();
      const start = recorder.states.length;
      const initial = recorder.states[0];

      navigate('/list?page=3&utm_source=mail');

      // the schema's fields are unchanged, so the store snapshot is the same
      // object and React doesn't render (2.x rendered once)
      expect(recorder.since(start).renders).toBe(0);
      expect(recorder.states[recorder.states.length - 1]).toBe(initial);
    });

    it('should not render when navigating to the same query', () => {
      const { recorder } = renderHookComponent();
      const start = recorder.states.length;

      navigate('/list?page=3');

      expect(recorder.since(start).renders).toBe(0);
    });

    it('should render once for an external change and show the new value', () => {
      const { recorder } = renderHookComponent();
      const start = recorder.states.length;

      navigate('/list?page=2');

      // the store snapshot is read during render (2.x rendered the old state
      // first and re-read it in a layout effect)
      expect(recorder.since(start)).toEqual({
        renders: 1,
        last: { page: 2, q: null },
      });
    });
  });

  describe('usePersistentState', () => {
    it('should keep the state object across re-renders with a new `get` and equal values', () => {
      const recorder = createRecorder();
      let rerender!: () => void;

      function Component() {
        const [, setTick] = useState(0);
        rerender = () => setTick((tick) => tick + 1);

        const [state] = usePersistentState(schema, {
          // a new function returning a new (but equal) string on every render
          get: (key) => (key === 'page' ? String(3) : null),
          save: () => {},
        });
        recorder.record(state);
        return null;
      }

      render(<Component />);
      const start = recorder.states.length;

      for (let i = 0; i < 5; i += 1) act(() => rerender());

      expect(recorder.since(start).renders).toBe(5);
      expect(new Set(recorder.states).size).toBe(1);
    });
  });

  describe('useLocalStorageState', () => {
    const renderHookComponent = () => {
      const recorder = createRecorder();
      const api: { setState?: SetState; setKey?: (key: string) => void } = {};

      function Component() {
        const [key, setKey] = useState('a');
        const [state, setState] = useLocalStorageState(schema, { key });
        api.setState = setState;
        api.setKey = setKey;
        recorder.record(state);
        return null;
      }

      render(<Component />);

      return {
        recorder,
        setState: (update: Partial<State>) => api.setState!(update),
        setKey: (key: string) => api.setKey!(key),
      };
    };

    it('should render once for its own update', () => {
      const { recorder, setState } = renderHookComponent();
      const start = recorder.states.length;

      act(() => setState({ page: 5 }));

      expect(recorder.since(start)).toEqual({
        renders: 1,
        last: { page: 5, q: null },
      });
    });

    it('should load the new key in one render', () => {
      localStorage.setItem('b', JSON.stringify({ page: '9' }));
      const { recorder, setKey } = renderHookComponent();
      const start = recorder.states.length;

      act(() => setKey('b'));

      // the render with the new key reads the new key's data (2.x needed
      // three render calls)
      expect(recorder.since(start)).toEqual({
        renders: 1,
        last: { page: 9, q: null },
      });
    });
  });
});
