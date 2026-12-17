import * as api from './index';

describe('public API', () => {
  // other packages (e.g. @sasha.p/react-router-persistent-state) build on these
  // exports, so removing or renaming one is a breaking change
  it('should expose the documented exports', () => {
    expect(Object.keys(api).sort()).toEqual(
      [
        '$Boolean',
        '$Date',
        '$Json',
        '$Enum',
        '$Number',
        '$NumberArray',
        '$String',
        '$StringArray',
        'createDataTypeCtr',
        'getPersistedLocalStorageValues',
        'getPersistedSearchParams',
        'getPersistedSessionStorageValues',
        'getValues',
        'persistSearchParams',
        'persistToLocalStorage',
        'persistToSessionStorage',
        'serialize',
        'useLocalStorageState',
        'usePersistentState',
        'useSearchParamsState',
        'useSessionStorageState',
      ].sort(),
    );
  });

  it('should export functions', () => {
    Object.values(api).forEach((value) => {
      expect(typeof value).toBe('function');
    });
  });
});
