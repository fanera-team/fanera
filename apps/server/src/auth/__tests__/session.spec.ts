import { UnauthorizedException } from '@nestjs/common';
import { authUser, createAuthFixture } from './auth.fixture.js';

describe('AuthService: refresh and logout', () => {
  it('обновляет только access-токен по действующей refresh-сессии', async () => {
    const { auth, users, refreshSessions } = await createAuthFixture();
    refreshSessions.findUserId.mockResolvedValue(authUser.id);
    users.findById.mockResolvedValue(authUser);

    const response = await auth.refresh('existing-refresh-token');
    expect(response.accessToken).toBe('signed-access-token');
    expect(refreshSessions.issue).not.toHaveBeenCalled();
    expect(refreshSessions.findUserId).toHaveBeenCalledWith(
      'existing-refresh-token',
    );
  });

  it('отвергает отсутствующую refresh-сессию и отзывает текущую при выходе', async () => {
    const { auth, refreshSessions } = await createAuthFixture();
    refreshSessions.findUserId.mockResolvedValue(null);
    await expect(auth.refresh('missing-token')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await auth.logout('current-token');
    expect(refreshSessions.revoke).toHaveBeenCalledWith('current-token');
  });
});
