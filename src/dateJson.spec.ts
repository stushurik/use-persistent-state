import { $Date, $Json } from './dataTypes';
import { InferFromSchema } from './types';
import { serialize } from './utils';

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B
  ? 1
  : 2
  ? true
  : false;
const assertType = <T extends true>(value: T) => value;

describe('$Date', () => {
  const epoch = new Date(0);

  it('should store an ISO string and read it back', () => {
    const date = new Date('2026-12-06T10:30:00.000Z');

    expect($Date().serialize(date)).toBe('2026-12-06T10:30:00.000Z');
    expect($Date().deserialize('2026-12-06T10:30:00.000Z')).toEqual(date);
  });

  it.each([null, undefined, '', 'not a date'])(
    'should fall back for %p',
    (input) => {
      expect($Date().deserialize(input)).toBeNull();
      expect($Date({ defaultValue: epoch }).deserialize(input)).toBe(epoch);
    },
  );

  it("should store an invalid Date as '', which reads back as the fallback", () => {
    const dataType = $Date({ defaultValue: epoch });
    const serialized = dataType.serialize(new Date('x'));

    expect(serialized).toBe('');
    expect(dataType.deserialize(serialized)).toBe(epoch);
  });

  it('should store a timestamp with format: timestamp', () => {
    const date = new Date('2026-12-06T10:30:00.000Z');
    const dataType = $Date({ format: 'timestamp' });

    expect(dataType.serialize(date)).toBe('1796553000000');
    expect(dataType.deserialize('1796553000000')).toEqual(date);
  });

  it.each([
    ['an ISO string', '2026-12-06T10:30:00.000Z', 1796553000000],
    ['a timestamp', '1796553000000', 1796553000000],
    ['a negative timestamp', '-86400000', -86400000],
    ['a timestamp of 0', '0', 0],
  ])('should read %s in either format', (_, input, time) => {
    expect($Date().deserialize(input)?.getTime()).toBe(time);
    expect($Date({ format: 'timestamp' }).deserialize(input)?.getTime()).toBe(
      time,
    );
  });

  it('should fall back for a timestamp out of the Date range', () => {
    expect($Date().deserialize('9'.repeat(20))).toBeNull();
  });

  it("should store an invalid Date as '' with format: timestamp", () => {
    expect($Date({ format: 'timestamp' }).serialize(new Date('x'))).toBe('');
  });

  it('should type the field as Date or Date | null', () => {
    const schema = { from: $Date(), to: $Date({ defaultValue: epoch }) };
    type Data = InferFromSchema<typeof schema>;

    assertType<Equal<Data['from'], Date | null>>(true);
    assertType<Equal<Data['to'], Date>>(true);
    expect(schema.to.deserialize(null)).toBe(epoch);
  });
});

describe('$Json', () => {
  type Filter = { status: 'open' | 'closed'; tags: string[] };

  it('should round-trip a JSON value', () => {
    const dataType = $Json<Filter>();
    const value: Filter = { status: 'closed', tags: ['a', 'b'] };

    expect(dataType.serialize(value)).toBe(
      '{"status":"closed","tags":["a","b"]}',
    );
    expect(dataType.deserialize(dataType.serialize(value))).toEqual(value);
  });

  it.each([null, undefined, '', '{not json'])(
    'should fall back for %p',
    (input) => {
      const defaultValue: Filter = { status: 'open', tags: [] };

      expect($Json<Filter>().deserialize(input)).toBeNull();
      expect($Json({ defaultValue }).deserialize(input)).toBe(defaultValue);
    },
  );

  it('should validate with parse and fall back when it throws', () => {
    const parse = (value: unknown): Filter => {
      const filter = value as Filter;
      if (filter?.status !== 'open' && filter?.status !== 'closed') {
        throw new Error('invalid filter');
      }
      return { status: filter.status, tags: filter.tags ?? [] };
    };
    const dataType = $Json({
      parse,
      defaultValue: { status: 'open', tags: [] },
    });

    expect(dataType.deserialize('{"status":"closed"}')).toEqual({
      status: 'closed',
      tags: [],
    });
    expect(dataType.deserialize('{"status":"weird"}')).toEqual({
      status: 'open',
      tags: [],
    });
  });

  it('should infer T from defaultValue, parse or an explicit type', () => {
    const schema = {
      explicit: $Json<Filter>(),
      fromDefault: $Json({ defaultValue: { page: 1 } }),
      fromParse: $Json({ parse: (value) => Number(value) }),
    };
    type Data = InferFromSchema<typeof schema>;

    assertType<Equal<Data['explicit'], Filter | null>>(true);
    assertType<Equal<Data['fromDefault'], { page: number }>>(true);
    assertType<Equal<Data['fromParse'], number | null>>(true);

    expect(
      serialize(schema, {
        explicit: null,
        fromDefault: { page: 2 },
        fromParse: 3,
      }),
    ).toEqual({
      explicit: undefined,
      fromDefault: '{"page":2}',
      fromParse: '3',
    });
  });
});
