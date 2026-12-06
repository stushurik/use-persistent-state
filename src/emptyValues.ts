/**
 * How empty values (`''`, `[]`) are handled. See the `emptyValues` option.
 *
 * - `'legacy'` (default, **deprecated**): empty values are treated as
 *   missing. `''` read from storage gives the default value (or `null`), empty
 *   values aren't written to the URL, and empty arrays can't be restored. The
 *   default changes to `'preserve'` in the next major version.
 * - `'preserve'`: empty values are values. `''` is stored and restored as
 *   `''`; `[]` and `['']` are stored as `'[]'` and `"['']"` and restored as
 *   such. Only a missing value gives the default (or `null`).
 */
export type EmptyValues = 'legacy' | 'preserve';

export interface EmptyValuesOption {
  /**
   * How empty values (`''`, `[]`) are handled: `'preserve'` keeps them, while
   * `'legacy'` (the current default, **deprecated**) treats them as missing.
   * See {@link EmptyValues}.
   */
  emptyValues?: EmptyValues;
}

/** Passed by the hooks and helpers to `DataType.serialize` / `deserialize`. */
export interface DataTypeContext {
  emptyValues: EmptyValues;
}

export const isPreserve = (context?: DataTypeContext) =>
  context?.emptyValues === 'preserve';

const LEGACY_WARNING =
  "[use-persistent-state] The 'legacy' emptyValues mode is deprecated and " +
  "will stop being the default in the next major version. In this mode '' " +
  'and empty arrays are treated as missing values. ' +
  "Pass `emptyValues: 'preserve'` to keep empty values. " +
  'See https://github.com/stushurik/use-persistent-state/issues/12';

let legacyWarningShown = false;

// Written as the exact expression `process.env.NODE_ENV` so that consumers'
// bundlers (webpack DefinePlugin, Vite `define`, ...) can replace it. Without
// a bundler (UMD in a plain page) `process` doesn't exist, hence the try.
const isProduction = () => {
  try {
    return process.env.NODE_ENV === 'production';
  } catch {
    return false;
  }
};

/**
 * Returns the effective mode (`'legacy'` when not set). Using the legacy mode
 * logs a deprecation warning once per page load, outside production.
 */
export const resolveEmptyValues = (emptyValues?: EmptyValues): EmptyValues => {
  const mode = emptyValues ?? 'legacy';

  if (mode === 'legacy' && !legacyWarningShown && !isProduction()) {
    legacyWarningShown = true;
    // eslint-disable-next-line no-console
    console.warn(LEGACY_WARNING);
  }

  return mode;
};
