import { $Number, $NumberArray } from './dataTypes';

describe('non-numeric input', () => {
  describe('$Number', () => {
    it.each(['abc', 'NaN', '-', 'null'])(
      'should fall back to the default value for %p',
      (input) => {
        expect($Number({ defaultValue: 5 }).deserialize(input)).toBe(5);
      },
    );

    it.each(['abc', 'NaN', '-', 'null'])(
      'should fall back to null for %p if default value is not provided',
      (input) => {
        expect($Number().deserialize(input)).toBeNull();
      },
    );

    it.each([
      ['0', 0],
      ['-1.5', -1.5],
      ['1e3', 1000],
      ['Infinity', Infinity],
    ])('should still parse %p', (input, expected) => {
      expect($Number({ defaultValue: 5 }).deserialize(input)).toBe(expected);
      expect($Number().deserialize(input)).toBe(expected);
    });
  });

  describe('$NumberArray', () => {
    it.each(['1,abc', 'abc', '1,,2'])(
      'should fall back to the default value for %p',
      (input) => {
        expect($NumberArray({ defaultValue: [7] }).deserialize(input)).toEqual([
          7,
        ]);
      },
    );

    it.each(['1,abc', 'abc', '1,,2'])(
      'should fall back to null for %p if default value is not provided',
      (input) => {
        expect($NumberArray().deserialize(input)).toBeNull();
      },
    );

    it('should still parse valid numbers', () => {
      expect($NumberArray({ defaultValue: [] }).deserialize('0,-1.5')).toEqual([
        0, -1.5,
      ]);
      expect($NumberArray().deserialize('0,-1.5')).toEqual([0, -1.5]);
    });
  });
});
