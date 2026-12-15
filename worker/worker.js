// Cloudflare Worker que guarda las suscripciones a avisos de la web app.
// Necesita: un espacio KV enlazado como SUBS y un secreto ADMIN_TOKEN.
// Opcional: la variable ALLOWED_ORIGIN (p. ej. https://tuusuario.github.io).
//
//   POST /subscribe        { subscription, equipos: [ids] }   (desde la app)
//   POST /unsubscribe      { endpoint }                      (desde la app)
//   GET  /subs             (Bearer ADMIN_TOKEN)  lista para GitHub Actions
//   POST /subs/delete      (Bearer ADMIN_TOKEN)  { ids }      borra caducadas
//
// Solo se guardan la suscripción técnica del navegador y los ids de equipo.

const SERVICIOS_PUSH = [
  /^web\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/,
  /\.notify\.windows\.com$/, /^android\.googleapis\.com$/,
];

async function idDe(endpoint) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  return [...new Uint8Array(h)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function cors(env, req) {
  const origen = req.headers.get('Origin') || '';
  const permitido = env.ALLOWED_ORIGIN || '*';
  return {
    'Access-Control-Allow-Origin': permitido === '*' ? '*' : (origen === permitido ? origen : permitido),
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

const json = (obj, status, headers) =>
  new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', ...headers } });

function esAdmin(req, env) {
  const a = req.headers.get('Authorization') || '';
  return env.ADMIN_TOKEN && a === `Bearer ${env.ADMIN_TOKEN}`;
}

export default {
  async fetch(req, env) {
    const h = cors(env, req);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    const { pathname } = new URL(req.url);

    try {
      if (pathname === '/subscribe' && req.method === 'POST') {
        const { subscription: sub, equipos } = await req.json();
        let host = '';
        try { host = new URL(sub?.endpoint).hostname; } catch {}
        if (!sub?.endpoint?.startsWith('https://') || !SERVICIOS_PUSH.some((r) => r.test(host)) ||
            !sub.keys?.p256dh || !sub.keys?.auth) {
          return json({ ok: false, error: 'Suscripción no válida' }, 400, h);
        }
        const lista = [...new Set((Array.isArray(equipos) ? equipos : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 40);
        const id = await idDe(sub.endpoint);
        if (!lista.length) { await env.SUBS.delete(`s:${id}`); return json({ ok: true, id, borrada: true }, 200, h); }
        await env.SUBS.put(`s:${id}`, JSON.stringify({
          sub: { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } },
          equipos: lista, t: Date.now(),
        }));
        return json({ ok: true, id }, 200, h);
      }

      if (pathname === '/unsubscribe' && req.method === 'POST') {
        const { endpoint } = await req.json();
        if (endpoint) await env.SUBS.delete(`s:${await idDe(endpoint)}`);
        return json({ ok: true }, 200, h);
      }

      if (pathname === '/subs' && req.method === 'GET') {
        if (!esAdmin(req, env)) return json({ error: 'No autorizado' }, 401, h);
        const out = [];
        let cursor;
        do {
          const r = await env.SUBS.list({ prefix: 's:', cursor });
          const vals = await Promise.all(r.keys.map((k) => env.SUBS.get(k.name, 'json')));
          r.keys.forEach((k, i) => vals[i] && out.push({ id: k.name.slice(2), ...vals[i] }));
          cursor = r.list_complete ? null : r.cursor;
        } while (cursor);
        return json(out, 200, h);
      }

      if (pathname === '/subs/delete' && req.method === 'POST') {
        if (!esAdmin(req, env)) return json({ error: 'No autorizado' }, 401, h);
        const { ids } = await req.json();
        await Promise.all((ids || []).slice(0, 500).map((id) => env.SUBS.delete(`s:${id}`)));
        return json({ ok: true }, 200, h);
      }

      if (pathname === '/') return json({ ok: true, servicio: 'avisos Juegos ECM' }, 200, h);
      return json({ error: 'No encontrado' }, 404, h);
    } catch (e) {
      return json({ ok: false, error: 'Petición no válida' }, 400, h);
    }
  },
};
