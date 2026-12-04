import { requestHash } from './request-hash.js';

function sameHash(left: Uint8Array, right: Uint8Array): boolean {
  return Buffer.from(left).equals(Buffer.from(right));
}

describe('requestHash', () => {
  const hash = (body: unknown) => requestHash('POST', '/workspaces', body);

  it('не зависит от порядка ключей в теле', () => {
    const first = hash({ name: 'A', nested: { b: 1, a: 2 } });
    const second = hash({ nested: { a: 2, b: 1 }, name: 'A' });

    expect(sameHash(first, second)).toBe(true);
  });

  it('учитывает метод, путь и тело', () => {
    const base = hash({ name: 'A' });

    expect(
      sameHash(base, requestHash('PATCH', '/workspaces', { name: 'A' })),
    ).toBe(false);
    expect(sameHash(base, requestHash('POST', '/boards', { name: 'A' }))).toBe(
      false,
    );
    expect(sameHash(base, hash({ name: 'B' }))).toBe(false);
  });

  it('сохраняет порядок элементов массива', () => {
    expect(sameHash(hash([1, 2]), hash([2, 1]))).toBe(false);
  });

  it('канонизирует объекты внутри массивов', () => {
    expect(sameHash(hash([{ a: 1, b: 2 }]), hash([{ b: 2, a: 1 }]))).toBe(true);
  });

  it('различает null, пустой массив и пустой объект', () => {
    const nullHash = hash(null);
    const emptyArrayHash = hash([]);
    const emptyObjectHash = hash({});

    expect(sameHash(nullHash, emptyArrayHash)).toBe(false);
    expect(sameHash(nullHash, emptyObjectHash)).toBe(false);
    expect(sameHash(emptyArrayHash, emptyObjectHash)).toBe(false);
  });
});
