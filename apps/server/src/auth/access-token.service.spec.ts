import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { decodeJwt, SignJWT } from 'jose';
import { AccessTokenService } from './access-token.service.js';

describe('AccessTokenService', () => {
  const userId = '019ac6a0-75bd-7653-beda-6fb26985a970';
  const secret = 'test-only-access-jwt-secret-with-32-chars';
  const otherSecret = 'other-test-only-access-jwt-secret-32-chars';

  async function createService(signingSecret = secret) {
    const moduleRef = await Test.createTestingModule({
      providers: [
        AccessTokenService,
        {
          provide: ConfigService,
          useValue: {
            get: (name: string) =>
              name === 'JWT_ACCESS_SECRET' ? signingSecret : 900,
          },
        },
      ],
    }).compile();
    return moduleRef.get(AccessTokenService);
  }

  it('выпускает токен с sub=userId на 15 минут и проверяет его', async () => {
    const service = await createService();
    const token = await service.issue(userId);
    const payload = decodeJwt(token);

    expect(Object.keys(payload).sort()).toEqual(['exp', 'iat', 'sub']);
    if (payload.exp === undefined || payload.iat === undefined) {
      throw new Error('access JWT must contain iat and exp');
    }
    expect(payload.exp - payload.iat).toBe(900);
    await expect(service.verify(token)).resolves.toBe(userId);
  });

  it('отвергает истёкший токен', async () => {
    const service = await createService();
    const expired = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(userId)
      .setIssuedAt(0)
      .setExpirationTime(1)
      .sign(new TextEncoder().encode(secret));

    await expect(service.verify(expired)).resolves.toBeNull();
  });

  it('отвергает токен с изменённым payload', async () => {
    const service = await createService();
    const token = await service.issue(userId);
    const [header, , signature] = token.split('.');
    const changedPayload = Buffer.from(
      JSON.stringify({ sub: '019ac6a0-75bd-7653-beda-6fb26985a971' }),
    ).toString('base64url');

    await expect(
      service.verify(`${header}.${changedPayload}.${signature}`),
    ).resolves.toBeNull();
  });

  it('отвергает токен, подписанный другим секретом', async () => {
    const issuer = await createService(otherSecret);
    const verifier = await createService();

    await expect(
      verifier.verify(await issuer.issue(userId)),
    ).resolves.toBeNull();
  });

  it('отвергает подписанный токен без корректного sub', async () => {
    const service = await createService();
    for (const subject of [undefined, 'not-a-uuid']) {
      const signer = new SignJWT({})
        .setProtectedHeader({ alg: 'HS256' })
        .setExpirationTime('15m');
      const token = await (subject ? signer.setSubject(subject) : signer).sign(
        new TextEncoder().encode(secret),
      );
      await expect(service.verify(token)).resolves.toBeNull();
    }
  });
});
