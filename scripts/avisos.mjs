// Envía avisos (web push) a quien sigue a alguno de los equipos de cada novedad.
// Las suscripciones las guarda el Worker de Cloudflare (carpeta worker/).
// En el servidor solo se guardan ids de equipo: nunca el nombre de los niños.

import webpush from 'web-push';

const EMOJI = { 'BALONCESTO': '🏀', 'FÚTBOL SALA': '⚽', 'VOLEIBOL': '🏐' };
const MIN = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'en']);

export function bonito(n) {
  return (n || '').toLowerCase().split(/(\s+)/).map((w, i) =>
    /^\s+$/.test(w) || (i > 0 && MIN.has(w)) ? w
      : w.replace(/^(["'(]?)(\p{L})/u, (_, a, b) => a + b.toUpperCase())).join('')
    .replace(/"(\p{L})"/gu, (_, l) => l.toUpperCase())
    .replace(/\b(Fesd|Ss|Ies|Ceip)\b/g, (m) => m.toUpperCase());
}

function fechaCorta(f) {
  const d = new Date(f + ':00');
  const dia = d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });
  return `${dia} a las ${f.slice(11, 16)}`;
}

export function mensaje(e) {
  const ico = EMOJI[(e.dep || '').toUpperCase()] || '🏅';
  const cat = bonito(e.comp);
  const url = `./#equipo-${e.l.id}-${e.v.id}`;
  if (e.tipo === 'resultado' || e.tipo === 'corregido') {
    const sets = e.sets?.length ? ` (${e.sets.join(', ')})` : '';
    return {
      title: `${ico} ${bonito(e.l.n)} ${e.gl} – ${e.gv} ${bonito(e.v.n)}`,
      body: `${e.tipo === 'corregido' ? 'Resultado corregido · ' : ''}${cat} · Jornada ${e.j}${sets}`,
      tag: `p${e.pid}`, url,
    };
  }
  const lugar = e.campo ? ` · ${bonito(e.campo.d)}` : '';
  return {
    title: `${ico} ${e.tipo === 'cambio' ? 'Cambio de horario' : 'Horario confirmado'}: jornada ${e.j}`,
    body: `${bonito(e.l.n)} – ${bonito(e.v.n)}, ${fechaCorta(e.f)}${lugar}`,
    tag: `h${e.pid}`, url,
  };
}

export async function enviarAvisos(eventos) {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, SUBS_URL, ADMIN_TOKEN, PUSH_DRY_RUN } = process.env;
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !SUBS_URL || !ADMIN_TOKEN) {
    console.log('Avisos sin configurar (faltan claves VAPID o el Worker): no se envía nada.');
    return;
  }
  webpush.setVapidDetails(VAPID_SUBJECT || 'mailto:avisos@example.com', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

  const base = SUBS_URL.replace(/\/$/, '');
  const auth = { Authorization: `Bearer ${ADMIN_TOKEN}` };
  const r = await fetch(`${base}/subs`, { headers: auth });
  if (!r.ok) { console.error(`No puedo leer las suscripciones: HTTP ${r.status}`); return; }
  const subs = await r.json();

  const caducadas = [];
  let enviados = 0;
  for (const s of subs) {
    const sigo = new Set(s.equipos || []);
    const mios = eventos.filter((e) => sigo.has(e.l.id) || sigo.has(e.v.id));
    if (!mios.length) continue;
    // Si hay muchas novedades a la vez, un solo aviso de resumen.
    const mensajes = mios.length > 3
      ? [{ title: `🏅 ${mios.length} novedades de tus equipos`, body: mios.slice(0, 3).map((e) => mensaje(e).title.replace(/^\S+\s/, '')).join(' · ') + '…', tag: 'resumen', url: './' }]
      : mios.map(mensaje);
    for (const m of mensajes) {
      try {
        if (PUSH_DRY_RUN) {
          webpush.generateRequestDetails(s.sub, JSON.stringify(m), { TTL: 6 * 3600 });
          console.log('  [prueba] aviso a', s.id, '→', m.title, '|', m.body);
        } else {
          await webpush.sendNotification(s.sub, JSON.stringify(m), { TTL: 6 * 3600, urgency: 'normal' });
        }
        enviados++;
      } catch (err) {
        if (err.statusCode === 404 || err.statusCode === 410) { caducadas.push(s.id); break; }
        console.error(`  Aviso fallido (${err.statusCode || err.message})`);
      }
    }
  }
  if (caducadas.length) {
    await fetch(`${base}/subs/delete`, {
      method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: caducadas }),
    }).catch(() => {});
  }
  console.log(`Avisos enviados: ${enviados} (${subs.length} suscripciones, ${caducadas.length} caducadas)`);
}
