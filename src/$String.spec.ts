import { $String } from './dataTypes';

describe('$String', () => {
  describe('null deserialization', () => {
    it('should deserialize null string as null string if default value is not provided', () => {
      const stringDataType = $String();

      expect(stringDataType.deserialize('null')).toBe('null');
    });

    it('should deserialize null string as null string (left as is) if default value is provided', () => {
      const stringDataType = $String({ defaultValue: '' });

      expect(stringDataType.deserialize('null')).toBe('null');
    });

    it('should deserialize null as default value if default value is provided', () => {
      const defaultValue = String(Math.random());
      const stringDataType = $String({ defaultValue });

      expect(stringDataType.deserialize(null)).toBe(defaultValue);
    });
  });
});
