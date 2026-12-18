import { $Boolean, $Number, $String } from './dataTypes';
import { getValues, serialize } from './utils';

describe('utils', () => {
  const schema = {
    name: $String({ defaultValue: 'guest' }),
    age: $Number({ defaultValue: 0 }),
    admin: $Boolean({ defaultValue: false }),
  };

  describe('getValues', () => {
    it('should deserialize every schema key from the storage', () => {
      const values: Record<string, string> = {
        name: 'john',
        age: '30',
        admin: 'true',
      };
      const get = jest.fn((key: string) => values[key] ?? null);

      expect(getValues(schema, { get })).toEqual({
        name: 'john',
        age: 30,
        admin: true,
      });
      expect(get.mock.calls.map(([key]) => key)).toEqual([
        'name',
        'age',
        'admin',
      ]);
    });

    it('should use defaults for missing keys', () => {
      expect(getValues(schema, { get: () => null })).toEqual({
        name: 'guest',
        age: 0,
        admin: false,
      });
    });

    it('should ignore storage keys that are not in the schema', () => {
      const values: Record<string, string> = { name: 'john', extra: 'x' };

      expect(getValues(schema, { get: (key) => values[key] ?? null })).toEqual({
        name: 'john',
        age: 0,
        admin: false,
      });
    });
  });

  describe('serialize', () => {
    it('should serialize every value with its data type', () => {
      expect(serialize(schema, { name: 'john', age: 30, admin: true })).toEqual(
        { name: 'john', age: '30', admin: 'true' },
      );
    });

    it('should serialize falsy values', () => {
      // falsy values that are also the defaults are only written without omitDefaults
      expect(
        serialize(
          schema,
          { name: '', age: 0, admin: false },
          { omitDefaults: false },
        ),
      ).toEqual({
        name: '',
        age: '0',
        admin: 'false',
      });
    });

    it('should leave undefined values out', () => {
      expect(
        serialize(schema, {
          name: 'john',
          age: undefined as unknown as number,
          admin: false,
        }),
      ).toEqual({ name: 'john', age: undefined, admin: undefined });
    });
  });
});
