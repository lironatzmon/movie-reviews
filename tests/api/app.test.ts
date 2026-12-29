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

  it('configures Swagger UI for smooth demos', async () => {
    const res = await request(app).get('/api-docs/swagger-ui-init.js');

    expect(res.text).toMatch(/"persistAuthorization": true/);
    expect(res.text).toMatch(/"tryItOutEnabled": true/);
    expect(res.text).toMatch(/"displayRequestDuration": true/);
    expect(res.text).toMatch(/"defaultModelsExpandDepth": -1/);
  });

  it('offers the seeded users as login examples', async () => {
    const { paths } = (await request(app).get('/api-docs.json')).body;

    const { examples } = paths['/api/auth/login'].post.requestBody.content['application/json'];

    expect(examples.admin.value).toEqual({ email: 'admin@example.com', password: 'admin1234' });
    expect(examples.user.value).toEqual({ email: 'user@example.com', password: 'user12345' });
  });
});
