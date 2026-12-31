// Pages: Access inyecta la aserción. El binding interno no recibe cookies ni cabeceras de identidad auxiliares.
export async function onRequest({ request, env, next }) {
  const url = new URL(request.url);
  const api = url.pathname === '/api' || url.pathname.startsWith('/api/');
  const headers = { 'Cache-Control': 'private, no-store' };
  try {
    const assertion = request.headers.get('Cf-Access-Jwt-Assertion');
    if (!assertion) return new Response(null, { status: 401, headers });
    const target = api ? url : new URL('/api/session', url);
    const forwarded = new Headers({ 'Cf-Access-Jwt-Assertion': assertion });
    const write = api && ['PATCH','POST','DELETE'].includes(request.method);
    if (write) {
      if (request.headers.get('Origin') !== url.origin || request.headers.get('X-Codex') !== '1') {
        return new Response(null, {status:403, headers});
      }
      forwarded.set('X-Codex','1');
      forwarded.set('Content-Type',request.headers.get('Content-Type') || '');
    }
    const response = await env.API.fetch(new Request(target, {
      method: request.method, headers: forwarded,
      ...(write ? {body:request.body, duplex:'half'} : {}),
    }));
    if (api || !response.ok) return response;
    await response.body?.cancel();
    const asset = await next();
    const result = new Response(asset.body, asset);
    result.headers.set('Cache-Control', headers['Cache-Control']);
    result.headers.set('X-Frame-Options','DENY');
    result.headers.append('Content-Security-Policy',"frame-ancestors 'none'");
    return result;
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
