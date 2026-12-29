import { randomUUID } from 'crypto';
import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import { AuthUser } from '../types/auth';

type ExpiresIn = SignOptions['expiresIn'];

export function signToken({ id, role }: AuthUser): string {
  return jwt.sign({ id, role }, env.jwtSecret, { expiresIn: env.jwtExpiresIn as ExpiresIn });
}

export function verifyToken(token: string): AuthUser {
  const { id, role } = jwt.verify(token, env.jwtSecret) as AuthUser;
  return { id, role };
}

export function signRefreshToken(userId: string): string {
  return jwt.sign({ id: userId }, env.refreshTokenSecret, {
    expiresIn: env.refreshTokenExpiresIn as ExpiresIn,
    jwtid: randomUUID(), // makes every token unique, even two signed in the same second
  });
}

export function verifyRefreshToken(token: string): string {
  return (jwt.verify(token, env.refreshTokenSecret) as { id: string }).id;
}
