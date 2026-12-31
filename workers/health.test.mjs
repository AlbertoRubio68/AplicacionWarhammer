import assert from 'node:assert/strict';
import test from 'node:test';
import worker from './health.mjs';

function bindings(environment) {
  const unexpectedIO = () => assert.fail('No se debe consultar D1 ni R2');
  return {
    ENVIRONMENT: environment,
    DB: { prepare: unexpectedIO },
    IMAGES: { head: unexpectedIO },
  };
}

function request(path = '/health', method = 'GET') {
  return new Request(`https://worker.invalid${path}`, { method });
}

for (const environment of ['dev', 'prod']) {
  test(`GET /health devuelve solo el estado y el entorno ${environment}`, async () => {
    const response = await worker.fetch(request(), bindings(environment));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.match(response.headers.get('Content-Type'), /^application\/json\b/);
    assert.deepEqual(await response.json(), { status: 'ok', environment });
  });
}

test('una ruta desconocida devuelve 404 incluso con otro método', async () => {
  for (const method of ['GET', 'POST']) {
    const response = await worker.fetch(request('/health/', method), bindings('dev'));
    assert.equal(response.status, 404);
  }
});

test('/health solo permite GET', async () => {
  for (const method of ['POST', 'HEAD', 'OPTIONS', 'PUT', 'PATCH', 'DELETE']) {
    const response = await worker.fetch(request('/health', method), bindings('dev'));
    assert.equal(response.status, 405, method);
    assert.equal(response.headers.get('Allow'), 'GET');
  }
});

test('una configuración ausente o inválida devuelve 503 sin detalles', async () => {
  const valid = bindings('prod');
  for (const env of [
    bindings('local'), bindings('staging'), bindings(undefined), undefined,
    { ...valid, DB: undefined }, { ...valid, DB: {} }, { ...valid, DB: { prepare: true } },
    { ...valid, IMAGES: undefined }, { ...valid, IMAGES: {} }, { ...valid, IMAGES: { head: true } },
  ]) {
    const response = await worker.fetch(request(), env);
    assert.equal(response.status, 503);
    assert.equal(await response.text(), 'Service Unavailable');
  }
});
