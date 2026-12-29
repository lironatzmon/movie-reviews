import { createHash } from 'crypto';
import bcrypt from 'bcryptjs';
import { MAX_SESSIONS, User, UserDocument } from '../models/User';
import { AppError } from '../utils/AppError';
import { signRefreshToken, signToken, verifyRefreshToken } from '../utils/jwt';
import { LoginInput, RegisterInput } from '../validators/auth.validator';

const SALT_ROUNDS = 10;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const accessTokenFor = (user: UserDocument) => signToken({ id: user.id, role: user.role });

async function startSession(user: UserDocument) {
  const refreshToken = signRefreshToken(user.id);
  await User.updateOne(
    { _id: user.id },
    { $push: { refreshTokens: { $each: [hashToken(refreshToken)], $slice: -MAX_SESSIONS } } },
  );
  return { user, accessToken: accessTokenFor(user), refreshToken };
}

export async function register({ name, email, password }: RegisterInput) {
  if (await User.exists({ email })) throw new AppError(409, 'Email already in use');

  const hashed = await bcrypt.hash(password, SALT_ROUNDS);
  const user = await User.create({ name, email, password: hashed });
  return startSession(user);
}

export async function login({ email, password }: LoginInput) {
  const user = await User.findOne({ email }).select('+password');
  if (!user || !(await bcrypt.compare(password, user.password))) {
    throw new AppError(401, 'Invalid email or password');
  }
  return startSession(user);
}

function readRefreshToken(token: string) {
  try {
    return { userId: verifyRefreshToken(token), hash: hashToken(token) };
  } catch {
    throw new AppError(401, 'Invalid or expired refresh token');
  }
}

/** A valid token that is not stored was already used, so it may be stolen: end every session. */
async function rejectReusedToken(userId: string): Promise<never> {
  await User.updateOne({ _id: userId }, { refreshTokens: [] });
  throw new AppError(401, 'Refresh token was already used');
}

export async function refresh(token: string) {
  const { userId, hash } = readRefreshToken(token);
  const refreshToken = signRefreshToken(userId);
  // Finding and replacing in one operation guarantees that a token is used only once.
  const user = await User.findOneAndUpdate(
    { _id: userId, refreshTokens: hash },
    { $set: { 'refreshTokens.$': hashToken(refreshToken) } },
  );
  if (!user) return rejectReusedToken(userId);
  return { accessToken: accessTokenFor(user), refreshToken };
}

export async function logout(token: string): Promise<void> {
  const { userId, hash } = readRefreshToken(token);
  const user = await User.findOneAndUpdate(
    { _id: userId, refreshTokens: hash },
    { $pull: { refreshTokens: hash } },
  );
  if (!user) await rejectReusedToken(userId);
}

export async function getMe(userId: string) {
  const user = await User.findById(userId);
  if (!user) throw new AppError(404, 'User not found');
  return user;
}
