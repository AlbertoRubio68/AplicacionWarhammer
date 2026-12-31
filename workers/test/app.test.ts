import { it, expect } from 'vitest';
import { createApp } from '../api/src/app';
import type { Env } from '../api/src/env';

import { issuer } from './fixture.mjs';

const app = createApp();
const auth = issuer();

it('solo acepta la sesión de aplicación firmada, vigente y autorizada', async () => {
  const request = (jwt: string, config = auth.config) => app.request('/api/session', {
    headers: { 'Cf-Access-Jwt-Assertion': jwt },
  }, { ...env, ...config });
  const valid = await auth.issue();
  expect((await request(valid)).status).toBe(200);
  expect((await request(valid, { ...auth.config, ACCESS_AUD: '' })).status).toBe(401);
  expect((await request(await issuer().issue())).status).toBe(401);
  for (const claims of [{ exp: 1 }, { exp: undefined }, { aud: 'other' }, { iss: 'other' },
    { nbf: 9999999999 }, { type: 'org' }, { sub: undefined }]) {
    expect((await request(await auth.issue(claims))).status).toBe(401);
  }
  expect((await request(await auth.issue({ sub: 'other' }))).status).toBe(403);
});
const env = { ENVIRONMENT: 'local', DB: { prepare() {} }, IMAGES: { head() {} } } as unknown as Env;

it('comprueba los bindings sin consultar datos', async () => {
  const res = await app.request('/health', {}, env);
  expect(await res.json()).toEqual({ status: 'ok', environment: 'local' });
  expect(res.headers.get('cache-control')).toBe('no-store');
  expect((await app.request('/health', {}, {} as Env)).status).toBe(503);
});

it('no permite modificar la salud', async () => {
  expect((await app.request('/health', { method: 'PUT' }, env)).status).toBe(405);
});

it('no publica una API de datos sin sesión', async () => {
  for (const path of ['/api/miniatures', '/api/images/demo.txt']) {
    expect((await app.request(path, {}, env)).status).toBe(401);
  }
  expect((await app.request('/api/images/demo.txt', { method: 'PUT' }, env)).status).toBe(401);
});
