// Emulador de Access exclusivo de pruebas. No se incluye en el build ni en Pages Functions.
import { createServer } from 'node:http';
import { readdirSync, readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { localWorker } from '../../workers/test/local.mjs';
import { onRequest } from '../functions/_middleware.js';

const env = await localWorker();
const root = 'dist/frontend/browser';
const assets = new Set(readdirSync(root, { recursive: true }));
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ico': 'image/x-icon',
  '.html': 'text/html', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const cases = new Map([['/fixture/owner', {}], ['/fixture/expired', { exp: 1 }], ['/fixture/foreign', { sub: 'other' }]]);
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1:4173');
  const path = url.pathname;
  if (cases.has(path) || path === '/cdn-cgi/access/logout') {
    const cookie = cases.has(path) ? await env.issue(cases.get(path)) : '; Max-Age=0';
    res.writeHead(200, { 'Set-Cookie': `local=${cookie}; HttpOnly; SameSite=Strict; Path=/`, 'Cache-Control': 'no-store' });
    return res.end('Simulación LOCAL');
  }
  const jwt = req.headers.cookie?.match(/(?:^|; )local=([^;]+)/)?.[1];
  const headers = new Headers();
  if (jwt) headers.set('Cf-Access-Jwt-Assertion',jwt);
  for (const key of ['origin','content-type','x-codex']) if(req.headers[key]) headers.set(key,req.headers[key]);
  const request = new Request(url, { method: req.method, headers,
    ...(['GET','HEAD'].includes(req.method) ? {} : {body:req,duplex:'half'}) });
  const response = await onRequest({ request, env, next() {
    const file = assets.has(path.slice(1)) ? path.slice(1) : 'index.html';
    return new Response(readFileSync(`${root}/${file}`), { headers: { 'Content-Type': mime[extname(file)] || 'application/octet-stream' } });
  } });
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
});
server.listen(4173, '127.0.0.1');
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => {
  server.close();
  await env.dispose();
});
