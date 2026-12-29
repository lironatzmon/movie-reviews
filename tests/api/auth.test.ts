import request from 'supertest';
import app from '../../src/app';
import * as db from '../helpers/db';

beforeAll(db.connect);
afterEach(db.clear);
afterAll(db.close);

const user = { name: 'Liron', email: 'liron@example.com', password: 'secret123' };

const register = () => request(app).post('/api/auth/register').send(user);

describe('POST /api/auth/register', () => {
  it('returns 201 with the user (no password) and both tokens', async () => {
    const res = await register();

    expect(res.status).toBe(201);
    expect(res.body.data.accessToken).toEqual(expect.any(String));
    expect(res.body.data.refreshToken).toEqual(expect.any(String));
    expect(res.body.data.user).toMatchObject({ name: 'Liron', email: user.email, role: 'user' });
    expect(res.body.data.user.id).toEqual(expect.any(String));
    expect(res.body.data.user).not.toHaveProperty('password');
    expect(res.body.data.user).not.toHaveProperty('refreshTokens');
    expect(res.body.data.user).not.toHaveProperty('_id');
  });

  it('ignores a role sent by the client', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...user, role: 'admin' });

    expect(res.body.data.user.role).toBe('user');
  });

  it('returns 409 for a duplicate email', async () => {
    await register();

    const res = await register();

    expect(res.status).toBe(409);
  });

  it('returns 400 for invalid input', async () => {
    const res = await request(app).post('/api/auth/register').send({ email: 'bad' });

    expect(res.status).toBe(400);
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });
});

describe('POST /api/auth/login', () => {
  it('returns 200 and both tokens for valid credentials', async () => {
    await register();

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: user.password });

    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toEqual(expect.any(String));
    expect(res.body.data.refreshToken).toEqual(expect.any(String));
  });

  it('returns 401 for a wrong password', async () => {
    await register();

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'wrong-pass' });

    expect(res.status).toBe(401);
  });
});

describe('GET /api/auth/me', () => {
  it('returns the current user for a valid token', async () => {
    const { accessToken } = (await register()).body.data;

    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe(user.email);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get('/api/auth/me');

    expect(res.status).toBe(401);
  });
});

const post = (path: string, refreshToken?: string) =>
  request(app).post(`/api/auth/${path}`).send({ refreshToken });

describe('POST /api/auth/refresh', () => {
  it('returns new tokens and the new access token works', async () => {
    const { refreshToken } = (await register()).body.data;

    const res = await post('refresh', refreshToken);
    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${res.body.data.accessToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.refreshToken).not.toBe(refreshToken);
    expect(me.status).toBe(200);
  });

  it('blocks a refresh token that was already used', async () => {
    const { refreshToken } = (await register()).body.data;
    await post('refresh', refreshToken);

    const res = await post('refresh', refreshToken);

    expect(res.status).toBe(401);
  });

  it('returns 401 for an access token', async () => {
    const { accessToken } = (await register()).body.data;

    const res = await post('refresh', accessToken);

    expect(res.status).toBe(401);
  });

  it('returns 400 without a refresh token', async () => {
    const res = await post('refresh');

    expect(res.status).toBe(400);
  });
});

describe('POST /api/auth/logout', () => {
  it('returns 204 and the refresh token stops working', async () => {
    const { refreshToken } = (await register()).body.data;

    const res = await post('logout', refreshToken);
    const refresh = await post('refresh', refreshToken);

    expect(res.status).toBe(204);
    expect(refresh.status).toBe(401);
  });

  it('returns 401 for an invalid refresh token', async () => {
    const res = await post('logout', 'not-a-token');

    expect(res.status).toBe(401);
  });

  it('returns 400 without a refresh token', async () => {
    const res = await post('logout');

    expect(res.status).toBe(400);
  });
});

it('does not accept a refresh token as an access token', async () => {
  const { refreshToken } = (await register()).body.data;

  const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${refreshToken}`);

  expect(res.status).toBe(401);
});
