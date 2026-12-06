import { $Number } from './dataTypes';

describe('$Number', () => {
  describe('0 deserialization', () => {
    it('should deserialize "0" as 0 if default value is not provided', () => {
      const numberDataType = $Number();

      expect(numberDataType.deserialize('0')).toBe(0);
    });

    it('should deserialize "0" as 0 if default value is provided', () => {
      const numberDataType = $Number({ defaultValue: 5 });

      expect(numberDataType.deserialize('0')).toBe(0);
    });
  });
});
