import { $Enum } from './dataTypes';
import { InferFromSchema } from './types';
import { serialize } from './utils';

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B
  ? 1
  : 2
  ? true
  : false;
const assertType = <T extends true>(value: T) => value;

describe('$Enum', () => {
  const sort = $Enum(['asc', 'desc'], { defaultValue: 'asc' });
  const view = $Enum(['grid', 'list']);

  it('should round-trip the listed values', () => {
    expect(sort.deserialize(sort.serialize('desc'))).toBe('desc');
    expect(view.deserialize(view.serialize('list'))).toBe('list');
  });

  it.each([null, undefined, '', 'ASC', 'unknown'])(
    'should fall back for %p',
    (input) => {
      expect(sort.deserialize(input)).toBe('asc');
      expect(view.deserialize(input)).toBeNull();
    },
  );

  it('should accept an empty string when it is listed', () => {
    const optional = $Enum(['', 'all'], { defaultValue: 'all' });

    expect(optional.deserialize('')).toBe('');
  });

  it('should accept a readonly tuple', () => {
    const values = ['s', 'm', 'l'] as const;

    expect($Enum(values, { defaultValue: 'm' }).deserialize('l')).toBe('l');
  });

  it('should infer the union of the values', () => {
    const schema = { sort, view };
    type Data = InferFromSchema<typeof schema>;

    assertType<Equal<Data['sort'], 'asc' | 'desc'>>(true);
    assertType<Equal<Data['view'], 'grid' | 'list' | null>>(true);

    // @ts-expect-error a value outside the list
    serialize(schema, { sort: 'up', view: null });
    // @ts-expect-error a default outside the list
    $Enum(['asc', 'desc'], { defaultValue: 'up' });

    expect(serialize(schema, { sort: 'desc', view: 'grid' })).toEqual({
      sort: 'desc',
      view: 'grid',
    });
  });
});
