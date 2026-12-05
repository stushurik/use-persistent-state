import { $String, $StringArray, createDataTypeCtr } from './dataTypes';
import { DataType } from './types';

// These tests are mostly type-level: ts-jest type-checks this file, so a
// regression in the createDataTypeCtr overloads fails the suite.
describe('data type options', () => {
  it('should accept extra options without a default value', () => {
    const tags: DataType<string[], null> = $StringArray({ delimiter: '|' });

    expect(tags.serialize(['a', 'b'])).toBe('a|b');
    expect(tags.deserialize('a|b')).toEqual(['a', 'b']);
    expect(tags.deserialize(null)).toBeNull();
  });

  it('should keep the type non-nullable when a default value is given', () => {
    const tags = $StringArray({ delimiter: '|', defaultValue: [] });
    const value: string[] = tags.deserialize(null);

    expect(value).toEqual([]);
  });

  it('should keep the type nullable without a default value', () => {
    const value = $StringArray({ delimiter: '|' }).deserialize(null);

    // @ts-expect-error: string[] | null is not assignable to string[]
    const notNullable: string[] = value;

    expect(notNullable).toBeNull();
  });

  it('should still accept no options and an empty options object', () => {
    const a: DataType<string, null> = $String();
    const b: DataType<string, null> = $String({});

    expect(a.deserialize(null)).toBeNull();
    expect(b.deserialize(null)).toBeNull();
  });

  it('should support extra options of custom data types', () => {
    const $Prefixed = createDataTypeCtr<string, { prefix: string }>(
      (options) => ({
        serialize: (value) => `${options?.prefix}${value}`,
        deserialize: (serializedValue) =>
          serializedValue?.slice(options?.prefix.length) ??
          options?.defaultValue ??
          null,
      }),
    );

    const withoutDefault: DataType<string, null> = $Prefixed({ prefix: '#' });
    const withDefault: DataType<string, string> = $Prefixed({
      prefix: '#',
      defaultValue: 'none',
    });

    expect(withoutDefault.serialize('a')).toBe('#a');
    expect(withoutDefault.deserialize('#a')).toBe('a');
    expect(withDefault.deserialize(null)).toBe('none');
  });
});
