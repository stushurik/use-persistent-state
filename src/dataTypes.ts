import { DataTypeContext, isPreserve } from './emptyValues';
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
      deserialize: (serializedValue, context) => {
        if (isPreserve(context)) return serializedValue ?? options.defaultValue;

        return serializedValue ? serializedValue : options.defaultValue;
      },
    };
  }

  return {
    serialize: String,
    deserialize: (serializedValue, context) => {
      if (isPreserve(context)) return serializedValue ?? null;

      // legacy: older versions stored missing values as the string "null"
      if (serializedValue === 'null') return null;

      return serializedValue ? serializedValue : null;
    },
  };
});

// 'preserve' mode encoding of arrays that a plain join can't represent
const EMPTY_ARRAY = '[]';
const ARRAY_OF_EMPTY_STRING = "['']";
// prefixed to joined values that would otherwise be read as one of the above
const ESCAPE = '\\';

const serializeStringArray = (
  value: string[],
  delimiter: string,
  context?: DataTypeContext,
) => {
  const joined = value.join(delimiter);

  if (!isPreserve(context)) return joined;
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
  context?: DataTypeContext,
): string[] | null => {
  if (!isPreserve(context)) {
    return serializedValue ? serializedValue.split(delimiter) : null;
  }

  if (serializedValue === null || serializedValue === undefined) return null;
  // '' is how the legacy mode stores an empty array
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

    const serialize = (value: string[], context?: DataTypeContext) =>
      serializeStringArray(value, delimiter, context);

    if (options?.defaultValue !== undefined) {
      return {
        serialize,
        deserialize: (serializedValue, context) =>
          deserializeStringArray(serializedValue, delimiter, context) ??
          options.defaultValue,
      };
    }

    return {
      serialize,
      deserialize: (serializedValue, context) =>
        deserializeStringArray(serializedValue, delimiter, context),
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
  context?: DataTypeContext,
) => {
  if (isPreserve(context)) {
    // '' is how the legacy mode stores an empty array
    if (serializedValue === '' || serializedValue === EMPTY_ARRAY) return [];
  }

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
    const serialize = (value: number[], context?: DataTypeContext) =>
      isPreserve(context) && value.length === 0 ? EMPTY_ARRAY : value.join();

    const parseOptions: NumberArrayOptions = {
      invalidItems: options?.invalidItems,
      parseItem: options?.parseItem,
    };

    if (options?.defaultValue !== undefined) {
      return {
        serialize,
        deserialize: (serializedValue, context) =>
          parseNumbers(serializedValue, parseOptions, context) ??
          options.defaultValue,
      };
    }

    return {
      serialize,
      deserialize: (serializedValue, context) =>
        parseNumbers(serializedValue, parseOptions, context),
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
