import request from 'supertest';
import app from '../../src/app';

describe('app', () => {
  it('returns a JSON 404 for unknown routes', async () => {
    const res = await request(app).get('/api/nope');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { message: 'Route GET /api/nope not found' } });
  });

  it('serves the OpenAPI spec with JWT security scheme', async () => {
    const res = await request(app).get('/api-docs.json');

    expect(res.status).toBe(200);
    expect(res.body.components.securitySchemes.bearerAuth).toMatchObject({ scheme: 'bearer' });
    expect(res.body.paths['/health']).toBeDefined();
  });

  it.each([
    ['/api/movies/{id}', 'MovieUpdate'],
    ['/api/reviews/{id}', 'ReviewUpdate'],
  ])('documents PUT %s as a partial update', async (path, name) => {
    const { paths, components } = (await request(app).get('/api-docs.json')).body;

    const { $ref } = paths[path].put.requestBody.content['application/json'].schema;

    expect($ref).toBe(`#/components/schemas/${name}`);
    expect(components.schemas[name].required).toBeUndefined();
    expect(Object.keys(components.schemas[name].properties).length).toBeGreaterThan(0);
  });

  it('serves Swagger UI', async () => {
    const res = await request(app).get('/api-docs/');

    expect(res.status).toBe(200);
  });
});
