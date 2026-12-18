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
      // parseFloat leniency is kept on purpose: a numeric prefix is enough
      ['12abc', 12],
      ['3.5px', 3.5],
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

    it('should keep parseFloat leniency for items', () => {
      expect(
        $NumberArray({ defaultValue: [] }).deserialize('12abc,3px'),
      ).toEqual([12, 3]);
    });

    it('should still parse valid numbers', () => {
      expect($NumberArray({ defaultValue: [] }).deserialize('0,-1.5')).toEqual([
        0, -1.5,
      ]);
      expect($NumberArray().deserialize('0,-1.5')).toEqual([0, -1.5]);
    });
  });

  describe('$NumberArray options', () => {
    describe("invalidItems: 'skip'", () => {
      it('should drop invalid items and keep the valid ones', () => {
        const dataType = $NumberArray({
          defaultValue: [7],
          invalidItems: 'skip',
        });

        expect(dataType.deserialize('1,abc,2,,3')).toEqual([1, 2, 3]);
      });

      it('should fall back to the default value if no item is valid', () => {
        const dataType = $NumberArray({
          defaultValue: [7],
          invalidItems: 'skip',
        });

        expect(dataType.deserialize('abc,def')).toEqual([7]);
      });

      it('should fall back to the default value for missing input', () => {
        const dataType = $NumberArray({
          defaultValue: [7],
          invalidItems: 'skip',
        });

        expect(dataType.deserialize(null)).toEqual([7]);
      });

      it("should read '' as an empty array (how 1.x stored [])", () => {
        expect(
          $NumberArray({ defaultValue: [7], invalidItems: 'skip' }).deserialize(
            '',
          ),
        ).toEqual([]);
      });
    });

    it("should fall back as a whole with invalidItems: 'fallback'", () => {
      const dataType = $NumberArray({
        defaultValue: [7],
        invalidItems: 'fallback',
      });

      expect(dataType.deserialize('1,abc')).toEqual([7]);
      expect(dataType.deserialize('1,2')).toEqual([1, 2]);
    });

    describe('parseItem', () => {
      const strictInteger = (item: string) =>
        /^-?\d+$/.test(item) ? Number(item) : NaN;

      it('should parse items with the custom parser', () => {
        const dataType = $NumberArray({
          defaultValue: [],
          parseItem: (item) => parseInt(item, 16),
        });

        expect(dataType.deserialize('ff,10')).toEqual([255, 16]);
      });

      it('should treat NaN from the custom parser as invalid', () => {
        const dataType = $NumberArray({
          defaultValue: [0],
          parseItem: strictInteger,
        });

        expect(dataType.deserialize('1,2.5')).toEqual([0]);
        expect(dataType.deserialize('1,-2')).toEqual([1, -2]);
      });

      it("should combine with invalidItems: 'skip'", () => {
        const dataType = $NumberArray({
          defaultValue: [],
          parseItem: strictInteger,
          invalidItems: 'skip',
        });

        expect(dataType.deserialize('1,2.5,12abc,3')).toEqual([1, 3]);
      });

      it('should not affect serialization', () => {
        const dataType = $NumberArray({
          defaultValue: [],
          parseItem: strictInteger,
        });

        expect(dataType.serialize([1, 2])).toBe('1,2');
      });
    });
  });
});
