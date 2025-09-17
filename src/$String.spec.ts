import { act, renderHook, RenderHookResult } from '@testing-library/react';

import { $String } from './dataTypes';
import { Storage } from './types';
import { usePersistentState } from './usePersistentState';

import { createMockStorage } from './usePersistentState.spec';

describe.only('$String', () => {
  describe('null deserialization', () => {
    it('should deserialize null string as null if default value is not provided', () => {
      const stringDataType = $String();

      expect(stringDataType.deserialize('null')).toBe(null);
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
