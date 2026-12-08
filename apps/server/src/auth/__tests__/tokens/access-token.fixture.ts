import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { AccessTokenService } from '../../tokens/access-token.service.js';

export const accessTokenSecret = 'test-only-access-jwt-secret-with-32-chars';
export const otherAccessTokenSecret =
  'other-test-only-access-jwt-secret-32-chars';

export async function createAccessTokenService(
  signingSecret = accessTokenSecret,
) {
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
