import {
  $Boolean,
  $Number,
  $NumberArray,
  $String,
  $StringArray,
  createDataTypeCtr,
} from './dataTypes';

describe('data types', () => {
  describe('$String', () => {
    it('should round-trip a string', () => {
      const dataType = $String();

      expect(dataType.deserialize(dataType.serialize('hello world'))).toBe(
        'hello world',
      );
    });

    it.each([null, undefined])(
      'should deserialize %p as null if default value is not provided',
      (input) => {
        expect($String().deserialize(input)).toBeNull();
      },
    );

    it.each([null, undefined])(
      'should deserialize %p as the default value',
      (input) => {
        expect($String({ defaultValue: 'guest' }).deserialize(input)).toBe(
          'guest',
        );
      },
    );

    it("should deserialize '' as an empty string, not as missing", () => {
      expect($String().deserialize('')).toBe('');
      expect($String({ defaultValue: 'guest' }).deserialize('')).toBe('');
    });
  });

  describe('$Number', () => {
    it.each([
      [0, '0'],
      [-1.5, '-1.5'],
      [1000, '1000'],
    ])('should serialize %p as %p', (value, serialized) => {
      expect($Number().serialize(value)).toBe(serialized);
    });

    it.each([
      ['0', 0],
      ['-1.5', -1.5],
      ['1e3', 1000],
    ])('should deserialize %p as %p', (serialized, value) => {
      expect($Number().deserialize(serialized)).toBe(value);
      expect($Number({ defaultValue: 7 }).deserialize(serialized)).toBe(value);
    });

    it.each([null, undefined, ''])(
      'should deserialize %p as the fallback',
      (input) => {
        expect($Number().deserialize(input)).toBeNull();
        expect($Number({ defaultValue: 7 }).deserialize(input)).toBe(7);
      },
    );
  });

  describe('$Boolean', () => {
    it.each([true, false])('should round-trip %p', (value) => {
      const dataType = $Boolean();

      expect(dataType.deserialize(dataType.serialize(value))).toBe(value);
    });

    it('should serialize booleans as "true"/"false"', () => {
      expect($Boolean().serialize(true)).toBe('true');
      expect($Boolean().serialize(false)).toBe('false');
    });

    it('should deserialize "false" as false even with a true default', () => {
      expect($Boolean({ defaultValue: true }).deserialize('false')).toBe(false);
    });

    it.each([null, undefined, ''])(
      'should deserialize %p as the fallback',
      (input) => {
        expect($Boolean().deserialize(input)).toBeNull();
        expect($Boolean({ defaultValue: true }).deserialize(input)).toBe(true);
      },
    );
  });

  describe('$StringArray', () => {
    it('should round-trip strings containing commas', () => {
      const dataType = $StringArray();
      const value = ['a,b', 'c', 'd e'];

      expect(dataType.deserialize(dataType.serialize(value))).toEqual(value);
    });

    it('should use a custom delimiter together with a default value', () => {
      const dataType = $StringArray({ delimiter: '|', defaultValue: ['x'] });

      expect(dataType.deserialize('a|b')).toEqual(['a', 'b']);
      expect(dataType.deserialize(null)).toEqual(['x']);
    });

    it.each([null, undefined])(
      'should deserialize %p as the fallback',
      (input) => {
        expect($StringArray().deserialize(input)).toBeNull();
        expect(
          $StringArray({ defaultValue: ['x'] }).deserialize(input),
        ).toEqual(['x']);
      },
    );
  });

  describe('$NumberArray', () => {
    it('should serialize as a comma-separated list', () => {
      expect($NumberArray().serialize([1, 2.5, -3])).toBe('1,2.5,-3');
    });

    it('should round-trip numbers if default value is provided', () => {
      const dataType = $NumberArray({ defaultValue: [] });

      expect(dataType.deserialize(dataType.serialize([0, 2.5, -3]))).toEqual([
        0, 2.5, -3,
      ]);
    });

    it.each([null, undefined])(
      'should deserialize %p as the fallback',
      (input) => {
        expect($NumberArray().deserialize(input)).toBeNull();
        expect($NumberArray({ defaultValue: [1] }).deserialize(input)).toEqual([
          1,
        ]);
      },
    );
  });

  describe('createDataTypeCtr', () => {
    const $Date = createDataTypeCtr<Date>((options) => ({
      serialize: (value) => value.toISOString(),
      deserialize: (serializedValue) =>
        serializedValue
          ? new Date(serializedValue)
          : options?.defaultValue ?? null,
    }));

    it('should build a custom data type without a default value', () => {
      const dataType = $Date();
      const date = new Date('2024-01-02T03:04:05.000Z');

      expect(dataType.serialize(date)).toBe('2024-01-02T03:04:05.000Z');
      expect(dataType.deserialize('2024-01-02T03:04:05.000Z')).toEqual(date);
      expect(dataType.deserialize(null)).toBeNull();
    });

    it('should pass the default value to the implementation', () => {
      const defaultValue = new Date(0);

      expect($Date({ defaultValue }).deserialize(null)).toBe(defaultValue);
    });

    it('should pass extra options to the implementation', () => {
      const impl = jest.fn(() => ({
        serialize: String,
        deserialize: () => null,
      }));
      const $Custom = createDataTypeCtr<string, { flag?: boolean }>(impl);

      $Custom({ defaultValue: 'x', flag: true });

      expect(impl).toHaveBeenCalledWith({ defaultValue: 'x', flag: true });
    });
  });
});
