export const createHealthWorker = (environments) => ({
  fetch(request, env) {
    const headers = { 'Cache-Control': 'no-store' };
    if (new URL(request.url).pathname !== '/health') {
      return new Response(null, { status: 404, headers });
    }
    if (request.method !== 'GET') {
      return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET' } });
    }

    const environment = env?.ENVIRONMENT;
    if (
      !environments.includes(environment) ||
      typeof env.DB?.prepare !== 'function' ||
      typeof env.IMAGES?.head !== 'function'
    ) {
      return new Response('Service Unavailable', { status: 503, headers });
    }

    return Response.json({ status: 'ok', environment }, { headers });
  },
});

export default createHealthWorker(['dev', 'prod']);
