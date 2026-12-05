import { DataType } from './types';

export const createDataTypeCtr = <T, ExtraOptions extends object = {}>(
  impl: (options?: { defaultValue?: T } & ExtraOptions) => DataType<T, any>,
) => {
  function $DataType(): DataType<T, null>;
  function $DataType(
    options: { defaultValue: T } & ExtraOptions,
  ): DataType<T, T>;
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

/** Parses a comma-separated list of numbers; `null` if any item is not a number. */
const parseNumbers = (serializedValue?: string | null) => {
  if (!serializedValue) return null;

  const values = serializedValue.split(',').map(parseFloat);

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

export const $NumberArray = createDataTypeCtr<number[]>((options) => {
  const serialize = (value: number[]) => {
    return value.join();
  };

  if (options?.defaultValue !== undefined) {
    return {
      serialize,
      deserialize: (serializedValue) =>
        parseNumbers(serializedValue) ?? options.defaultValue,
    };
  }

  return {
    serialize,
    deserialize: parseNumbers,
  };
});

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
