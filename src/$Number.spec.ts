import { $Number } from './dataTypes';

describe.only('$Number', () => {
  describe('0 deserialization', () => {
    it('should deserialize null string as null if default value is not provided', () => {
      const numberDataType = $Number();

      expect(numberDataType.deserialize('0')).toBe(0);
    });
  });
});
