// Sert les MP3 par morceaux (en-tête Range), sans quoi Safari et l'iPhone refusent de les lire.
export default {
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request);
    if (!new URL(request.url).pathname.startsWith('/audio/') || response.status !== 200) return response;

    const headers = new Headers(response.headers);
    headers.set('Accept-Ranges', 'bytes');
    const [, from, to] = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range') ?? '') ?? [];
    if (request.method !== 'GET' || (!from && !to)) return new Response(response.body, { headers });

    const data = await response.arrayBuffer();
    const size = data.byteLength;
    const start = from ? Number(from) : Math.max(0, size - Number(to));
    const end = from && to ? Math.min(Number(to), size - 1) : size - 1;
    if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    headers.set('Content-Range', `bytes ${start}-${end}/${size}`);
    headers.set('Content-Length', String(end - start + 1));
    return new Response(data.slice(start, end + 1), { status: 206, headers });
  }
};
