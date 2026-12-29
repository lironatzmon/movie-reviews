import { MAX_SESSIONS, User } from '../../src/models/User';
import * as authService from '../../src/services/auth.service';
import { verifyToken } from '../../src/utils/jwt';
import * as db from '../helpers/db';

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.close);

const input = { name: 'Rom', email: 'rom@example.com', password: 'secret123' };

describe('authService with a real database', () => {
  it('stores a hashed password that is not selected by default', async () => {
    await authService.register(input);

    const stored = await User.findOne({ email: input.email });
    const withPassword = await User.findOne({ email: input.email }).select('+password');

    expect(stored?.password).toBeUndefined();
    expect(withPassword?.password).not.toBe(input.password);
  });

  it('new users get the "user" role', async () => {
    const { user } = await authService.register(input);

    expect(user.role).toBe('user');
  });

  it('logs in with the registered credentials', async () => {
    await authService.register(input);

    const { user, accessToken, refreshToken } = await authService.login({
      email: input.email,
      password: input.password,
    });

    expect(user.email).toBe(input.email);
    expect(accessToken).toEqual(expect.any(String));
    expect(refreshToken).toEqual(expect.any(String));
  });

  it('getMe throws 404 for a deleted user', async () => {
    const { user } = await authService.register(input);
    await User.deleteOne({ _id: user.id });

    await expect(authService.getMe(user.id)).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('refresh tokens', () => {
  const storedTokens = async () =>
    (await User.findOne({ email: input.email }).select('+refreshTokens'))!.refreshTokens;

  it('stores only a hash of the refresh token', async () => {
    const { refreshToken } = await authService.register(input);

    const stored = await storedTokens();

    expect(stored).toHaveLength(1);
    expect(stored).not.toContain(refreshToken);
  });

  it('replaces the used token with a new one', async () => {
    const first = await authService.register(input);

    const second = await authService.refresh(first.refreshToken);

    expect(second.refreshToken).not.toBe(first.refreshToken);
    expect(await storedTokens()).toHaveLength(1);
  });

  it('invalidates every session when a used token is sent again', async () => {
    const first = await authService.register(input);
    const second = await authService.refresh(first.refreshToken);

    await expect(authService.refresh(first.refreshToken)).rejects.toMatchObject({
      statusCode: 401,
    });

    expect(await storedTokens()).toEqual([]);
    await expect(authService.refresh(second.refreshToken)).rejects.toMatchObject({
      statusCode: 401,
    });
  });

  it('lets only one of two parallel requests use the same token', async () => {
    const { refreshToken } = await authService.register(input);

    const results = await Promise.allSettled([
      authService.refresh(refreshToken),
      authService.refresh(refreshToken),
    ]);

    expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
  });

  it('puts the current role in the new access token', async () => {
    const { user, refreshToken } = await authService.register(input);
    await User.updateOne({ _id: user.id }, { role: 'admin' });

    const { accessToken } = await authService.refresh(refreshToken);

    expect(verifyToken(accessToken).role).toBe('admin');
  });

  it('rejects a refresh token of a deleted user', async () => {
    const { user, refreshToken } = await authService.register(input);
    await User.deleteOne({ _id: user.id });

    await expect(authService.refresh(refreshToken)).rejects.toMatchObject({ statusCode: 401 });
  });

  it('logs out one device and keeps the others', async () => {
    const laptop = await authService.register(input);
    const phone = await authService.login(input);

    await authService.logout(laptop.refreshToken);

    expect(await storedTokens()).toHaveLength(1);
    await expect(authService.refresh(phone.refreshToken)).resolves.toBeDefined();
  });

  it('invalidates every session when logging out with a used token', async () => {
    const { refreshToken } = await authService.register(input);
    await authService.refresh(refreshToken);

    await expect(authService.logout(refreshToken)).rejects.toMatchObject({ statusCode: 401 });

    expect(await storedTokens()).toEqual([]);
  });

  it('keeps only the most recent sessions', async () => {
    await authService.register(input);
    for (let i = 0; i < MAX_SESSIONS; i += 1) await authService.login(input);

    expect(await storedTokens()).toHaveLength(MAX_SESSIONS);
  });
});
