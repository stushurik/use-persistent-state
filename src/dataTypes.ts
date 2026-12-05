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
      deserialize: (serializedValue) =>
        serializedValue ? serializedValue : options.defaultValue,
    };
  }

  return {
    serialize: String,
    deserialize: (serializedValue) => {
      if (serializedValue === 'null') return null;

      return serializedValue ? serializedValue : null;
    },
  };
});

const defaultDelimiter = '*___delimiter___*';

export const $StringArray = createDataTypeCtr<string[], { delimiter?: string }>(
  (options) => {
    const delimiter = options?.delimiter ?? defaultDelimiter;

    const serialize = (value: string[]) => value.join(delimiter);

    if (options?.defaultValue !== undefined) {
      return {
        serialize,
        deserialize: (serializedValue) =>
          serializedValue
            ? serializedValue.split(delimiter)
            : options.defaultValue,
      };
    }

    return {
      serialize,
      deserialize: (serializedValue) =>
        serializedValue ? serializedValue.split(delimiter) : null,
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
    const serialize = (value: number[]) => {
      return value.join();
    };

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
