import { $NumberArray } from './dataTypes';

describe('$NumberArray', () => {
  describe('deserialization', () => {
    it('should deserialize to numbers if default value is not provided', () => {
      const numberArrayDataType = $NumberArray();

      expect(numberArrayDataType.deserialize('1,2.5,-3')).toEqual([1, 2.5, -3]);
    });

    it('should deserialize to numbers if default value is provided', () => {
      const numberArrayDataType = $NumberArray({ defaultValue: [] });

      expect(numberArrayDataType.deserialize('1,2.5,-3')).toEqual([1, 2.5, -3]);
    });

    it('should round-trip values if default value is not provided', () => {
      const numberArrayDataType = $NumberArray();

      expect(
        numberArrayDataType.deserialize(numberArrayDataType.serialize([0, 7])),
      ).toEqual([0, 7]);
    });
  });
});
