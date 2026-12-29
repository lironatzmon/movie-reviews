import jwt from 'jsonwebtoken';
import {
  signRefreshToken,
  signToken,
  verifyRefreshToken,
  verifyToken,
} from '../../../src/utils/jwt';

const user = { id: 'user-1', role: 'admin' } as const;

describe('access token', () => {
  it('signs a token and verifies it back to the same user', () => {
    expect(verifyToken(signToken(user))).toEqual(user);
  });

  it('throws on an invalid token', () => {
    expect(() => verifyToken('not-a-token')).toThrow();
  });

  it('throws on an expired token', () => {
    const token = signToken(user);
    const { exp } = jwt.decode(token) as { exp: number };
    jest.useFakeTimers({ now: (exp + 1) * 1000 });

    expect(() => verifyToken(token)).toThrow('jwt expired');

    jest.useRealTimers();
  });
});

describe('refresh token', () => {
  it('signs a token and verifies it back to the user id', () => {
    expect(verifyRefreshToken(signRefreshToken('user-1'))).toBe('user-1');
  });

  it('is different every time, even for the same user', () => {
    expect(signRefreshToken('user-1')).not.toBe(signRefreshToken('user-1'));
  });

  it('uses a different secret than the access token', () => {
    expect(() => verifyToken(signRefreshToken('user-1'))).toThrow();
    expect(() => verifyRefreshToken(signToken(user))).toThrow();
  });
});
