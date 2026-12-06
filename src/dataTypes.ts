import { DataType } from './types';

/**
 * Turns one implementation into a data type constructor, such as `$Number`,
 * whose return type depends on whether a `defaultValue` is passed:
 *
 * ```ts
 * $Number();                    // DataType<number, null>   → field is number | null
 * $Number({ defaultValue: 1 }); // DataType<number, number> → field is number
 * ```
 *
 * - `T`: the value type.
 * - `ExtraOptions`: options specific to the data type, accepted next to
 *   `defaultValue` (e.g. `{ delimiter?: string }` for `$StringArray`). They
 *   reach `impl` and are part of both public overloads.
 */
export const createDataTypeCtr = <T, ExtraOptions extends object = {}>(
  // One implementation serves both cases, so it may return either fallback
  // type: `DataType<T, any>`. The overloads below restore precise types.
  impl: (options?: { defaultValue?: T } & ExtraOptions) => DataType<T, any>,
) => {
  // The two overloads are the public signature of the returned function.
  // `defaultValue?: undefined` in the first one keeps them apart: a call with
  // a real `defaultValue` can't match it and falls through to the second.
  // Calls without options, with `{}`, or with only extra options get the
  // nullable `DataType<T, null>`.
  function $DataType(
    options?: { defaultValue?: undefined } & ExtraOptions,
  ): DataType<T, null>;
  function $DataType(
    options: { defaultValue: T } & ExtraOptions,
  ): DataType<T, T>;
  // Implementation signature: not callable from outside, only types the body.
  function $DataType(
    options?: { defaultValue?: T } & ExtraOptions,
  ): DataType<T, any> {
    return impl(options);
  }

  return $DataType;
};

export const $String = createDataTypeCtr<string>((options) => {
  if (options?.defaultValue !== undefined) {
    return {
      serialize: String,
      deserialize: (serializedValue) => serializedValue ?? options.defaultValue,
    };
  }

  return {
    serialize: String,
    deserialize: (serializedValue) => serializedValue ?? null,
  };
});

// encoding of arrays that a plain join can't represent
const EMPTY_ARRAY = '[]';
const ARRAY_OF_EMPTY_STRING = "['']";
// prefixed to joined values that would otherwise be read as one of the above
const ESCAPE = '\\';

const serializeStringArray = (value: string[], delimiter: string) => {
  const joined = value.join(delimiter);

  if (value.length === 0) return EMPTY_ARRAY;
  if (value.length === 1 && value[0] === '') return ARRAY_OF_EMPTY_STRING;

  const needsEscape =
    joined === EMPTY_ARRAY ||
    joined === ARRAY_OF_EMPTY_STRING ||
    joined.startsWith(ESCAPE);

  return needsEscape ? `${ESCAPE}${joined}` : joined;
};

/** `null` means "no value": the caller falls back to the default. */
const deserializeStringArray = (
  serializedValue: string | null | undefined,
  delimiter: string,
): string[] | null => {
  if (serializedValue === null || serializedValue === undefined) return null;
  // '' is how 1.x (by default) stored an empty array
  if (serializedValue === '' || serializedValue === EMPTY_ARRAY) return [];
  if (serializedValue === ARRAY_OF_EMPTY_STRING) return [''];

  const joined = serializedValue.startsWith(ESCAPE)
    ? serializedValue.slice(ESCAPE.length)
    : serializedValue;

  return joined.split(delimiter);
};

const defaultDelimiter = '*___delimiter___*';

export const $StringArray = createDataTypeCtr<string[], { delimiter?: string }>(
  (options) => {
    const delimiter = options?.delimiter ?? defaultDelimiter;

    const serialize = (value: string[]) =>
      serializeStringArray(value, delimiter);

    if (options?.defaultValue !== undefined) {
      return {
        serialize,
        deserialize: (serializedValue) =>
          deserializeStringArray(serializedValue, delimiter) ??
          options.defaultValue,
      };
    }

    return {
      serialize,
      deserialize: (serializedValue) =>
        deserializeStringArray(serializedValue, delimiter),
    };
  },
);

/** Parses a number; `null` for missing or non-numeric input (e.g. `?page=abc`). */
const parseNumber = (serializedValue?: string | null) => {
  const value = serializedValue ? parseFloat(serializedValue) : NaN;

  return Number.isNaN(value) ? null : value;
};

export type NumberArrayOptions = {
  /**
   * What to do when some items are not numbers (`parseItem` returns `NaN`):
   * - `'fallback'` (default): treat the whole value as missing, i.e. return
   *   the default value or `null`;
   * - `'skip'`: drop the invalid items and keep the rest; if no valid items
   *   are left, fall back as above.
   */
  invalidItems?: 'fallback' | 'skip';
  /** Parses a single item; return `NaN` for invalid input. Defaults to `parseFloat`. */
  parseItem?: (item: string) => number;
};

/** Parses a comma-separated list of numbers; `null` if there is no usable value. */
const parseNumbers = (
  serializedValue: string | null | undefined,
  { invalidItems = 'fallback', parseItem = parseFloat }: NumberArrayOptions,
) => {
  // '' is how 1.x (by default) stored an empty array
  if (serializedValue === '' || serializedValue === EMPTY_ARRAY) return [];

  if (!serializedValue) return null;

  const values = serializedValue.split(',').map((item) => parseItem(item));

  if (invalidItems === 'skip') {
    const validValues = values.filter((value) => !Number.isNaN(value));

    return validValues.length ? validValues : null;
  }

  return values.some(Number.isNaN) ? null : values;
};

export const $Number = createDataTypeCtr<number>((options) => {
  if (options?.defaultValue !== undefined) {
    return {
      serialize: String,
      deserialize: (serializedValue) =>
        parseNumber(serializedValue) ?? options.defaultValue,
    };
  }

  return {
    serialize: String,
    deserialize: parseNumber,
  };
});

export const $NumberArray = createDataTypeCtr<number[], NumberArrayOptions>(
  (options) => {
    // numbers never produce '' or '[]', so only the empty array needs encoding
    const serialize = (value: number[]) =>
      value.length === 0 ? EMPTY_ARRAY : value.join();

    const parseOptions: NumberArrayOptions = {
      invalidItems: options?.invalidItems,
      parseItem: options?.parseItem,
    };

    if (options?.defaultValue !== undefined) {
      return {
        serialize,
        deserialize: (serializedValue) =>
          parseNumbers(serializedValue, parseOptions) ?? options.defaultValue,
      };
    }

    return {
      serialize,
      deserialize: (serializedValue) =>
        parseNumbers(serializedValue, parseOptions),
    };
  },
);

export const $Boolean = createDataTypeCtr<boolean>((options) => {
  if (options?.defaultValue !== undefined) {
    return {
      serialize: String,
      deserialize: (serializedValue) =>
        serializedValue ? serializedValue === 'true' : options.defaultValue,
    };
  }

  return {
    serialize: String,
    deserialize: (serializedValue) =>
      serializedValue ? serializedValue === 'true' : null,
  };
});

/**
 * A `Date`, stored as an ISO string (`toISOString()`). An unparsable stored
 * value falls back to the default value (or `null`). An invalid `Date`
 * (`new Date('x')`) is stored as `''`, which reads back as the fallback.
 */
export const $Date = createDataTypeCtr<Date>((options) => {
  const fallback = options?.defaultValue ?? null;

  return {
    serialize: (value) =>
      Number.isNaN(value.getTime()) ? '' : value.toISOString(),
    deserialize: (serializedValue) => {
      if (!serializedValue) return fallback;

      const date = new Date(serializedValue);

      return Number.isNaN(date.getTime()) ? fallback : date;
    },
  };
});

export type JsonOptions<T> = {
  /**
   * Validates (and may transform) the parsed JSON; throw for invalid data.
   * Use it to plug in a schema library, e.g. `parse: (value) => Filter.parse(value)`.
   * Without it, the parsed value is trusted as `T`.
   */
  parse?: (value: unknown) => T;
};

/**
 * Any JSON-serializable value, stored with `JSON.stringify`. Unparsable JSON,
 * or a value that `parse` rejects, falls back to the default value (or
 * `null`). Meant for small values: URLs and localStorage have size limits.
 *
 * ```ts
 * $Json<Filter>({ defaultValue: { status: 'open' } });
 * $Json({ parse: (value) => FilterSchema.parse(value) }); // T from parse
 * ```
 */
// A generic function, unlike the data types above: `T` is chosen per call
// (explicitly, or inferred from `defaultValue` / `parse`). The overloads
// mirror `createDataTypeCtr`.
export function $Json<T>(
  options?: { defaultValue?: undefined } & JsonOptions<T>,
): DataType<T, null>;
export function $Json<T>(
  options: { defaultValue: T } & JsonOptions<T>,
): DataType<T, T>;
export function $Json<T>(
  options?: { defaultValue?: T } & JsonOptions<T>,
): DataType<T, T | null> {
  const fallback = options?.defaultValue ?? null;
  const parse = options?.parse ?? ((value: unknown) => value as T);

  return {
    serialize: (value) => JSON.stringify(value),
    deserialize: (serializedValue) => {
      if (serializedValue === null || serializedValue === undefined) {
        return fallback;
      }

      try {
        return parse(JSON.parse(serializedValue));
      } catch {
        return fallback;
      }
    },
  };
}
