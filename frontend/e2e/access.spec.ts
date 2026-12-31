import { expect, test } from '@playwright/test';

for (const [mode, status] of [['none', 401], ['expired', 401], ['foreign', 403], ['owner', 200]] as const) {
  test(`Pages, Worker y foto: ${mode}`, async ({ request }) => {
    if (mode !== 'none') await request.get(`/fixture/${mode}`);
    for (const path of ['/', '/miniatura/demo', '/api/session', '/api/miniatures', '/api/images/photo']) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(status);
      expect(response.headers()['cache-control']).toContain('no-store');
      if (status !== 200) expect((await response.body()).length).toBe(0);
      else if (path === '/api/miniatures') expect(await response.json()).toEqual([expect.objectContaining({ name: 'Ficticia local' }), expect.objectContaining({name:'Guardia del río'})]);
      else if (path === '/api/images/photo') {
        expect(response.headers()['content-type']).toBe('image/webp');
        expect((await response.body()).toString('ascii', 8, 12)).toBe('WEBP');
      } else if (path !== '/api/session') expect(await response.text()).toContain('<app-root>');
    }
    if (mode === 'owner') {
      expect((await request.get('/')).headers()['x-frame-options']).toBe('DENY');
      expect((await request.post('/api/review',{headers:{Origin:'https://other.invalid','X-Codex':'1'},data:{}})).status()).toBe(403);
      expect((await request.get('/api/images/foreign')).status()).toBe(404);
      expect((await request.put('/api/images/photo')).status()).toBe(405);
    }
  });
}
