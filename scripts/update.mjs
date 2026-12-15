// Descarga resultados, calendario y clasificaciones de todos los grupos,
// los guarda en docs/data para la web app, detecta novedades y envía los avisos.
//
//   MODE=full   recorre todas las jornadas de todos los grupos (una vez al día)
//   MODE=light  solo la jornada anterior, la actual y la siguiente de cada grupo,
//               más las jornadas con partidos ya pasados sin resultado
//   MODE=auto   (por defecto) full si faltan datos o el catálogo tiene más de 20 h

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ecm from './ecm.mjs';
import { enviarAvisos } from './avisos.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = process.env.DATA_DIR || path.join(RAIZ, 'docs', 'data');
const CONCURRENCIA = +process.env.CONCURRENCIA || 3;

const leer = async (f) => { try { return JSON.parse(await fs.readFile(f, 'utf8')); } catch { return null; } };
const escribir = async (f, obj) => {
  await fs.mkdir(path.dirname(f), { recursive: true });
  const txt = JSON.stringify(obj);
  const antes = await fs.readFile(f, 'utf8').catch(() => null);
  if (antes !== txt) await fs.writeFile(f, txt);
  return antes !== txt;
};

// Hora local de Madrid como "YYYY-MM-DDTHH:MM" (las fechas de ECM vienen así).
function ahoraMadrid(desfaseDias = 0) {
  const d = new Date(Date.now() + desfaseDias * 864e5);
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

async function enParalelo(items, fn, n = CONCURRENCIA) {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}

// ---------- Catálogo: deportes > competiciones > categorías > grupos ----------

async function leerCatalogo() {
  const { temporada, deportes } = await ecm.leerPortada();
  const cat = { temporada, deportes: [] };
  for (const d of deportes) {
    const comps = [];
    for (const c of await ecm.competiciones(d.id, temporada.id)) {
      const cats = [];
      for (const k of await ecm.categorias(c.Id)) {
        const gs = await ecm.grupos(k.Id, c.Id);
        if (gs.length) cats.push({ id: k.Id, n: k.Nombre, grupos: gs.map((g) => ({ id: g.Id, n: g.Nombre })) });
      }
      if (cats.length) comps.push({ id: c.Id, n: c.Nombre, cats });
    }
    if (comps.length) cat.deportes.push({ id: d.id, n: d.nombre, comps });
  }
  return cat;
}

function gruposDe(cat) {
  const out = [];
  for (const d of cat.deportes) for (const c of d.comps) for (const k of c.cats) for (const g of k.grupos)
    out.push({ g, d, c, k });
  return out;
}

// ---------- Un grupo ----------

async function actualizarGrupo({ g, d, c, k }, completo) {
  const fichero = path.join(DATA, 'g', `${g.id}.json`);
  const previo = await leer(fichero);
  const jornadas = new Map((previo?.jornadas || []).map((j) => [j.id, j]));
  const poner = (j) => { const x = ecm.jornadaCorta(j); if (x) jornadas.set(x.id, x); };

  const actual = await ecm.jornada(g.id, d.id, 0);
  poner(actual.previous); poner(actual.jornada); poner(actual.next);
  const vistas = new Set([actual.previous?.Id, actual.jornada?.Id, actual.next?.Id].filter(Boolean));

  if (completo || !previo) {
    // Recorre hacia atrás y hacia delante hasta el principio y el final.
    for (const dir of ['previous', 'next']) {
      const visto = new Set();
      let sig = actual[dir]?.Id;
      while (sig && !visto.has(sig) && visto.size < 60) {
        visto.add(sig);
        const r = await ecm.jornada(g.id, d.id, sig);
        poner(r.jornada);
        sig = r[dir]?.Id;
      }
    }
  } else {
    // Jornadas con partidos ya pasados (últimos 60 días) que aún no tienen resultado.
    const ahora = ahoraMadrid(), hace60 = ahoraMadrid(-60);
    const pendientes = [...jornadas.values()].filter((j) => !vistas.has(j.id) &&
      j.partidos.some((p) => !p.ok && p.v.id && p.l.id && p.f && p.f <= ahora && p.f >= hace60));
    for (const j of pendientes) poner((await ecm.jornada(g.id, d.id, j.id)).jornada);
  }

  const lista = [...jornadas.values()].sort((a, b) => a.num - b.num || a.f.localeCompare(b.f));
  const equipos = new Map();
  for (const f of ecm.clasificacion(actual.clasificacionJornada)) equipos.set(f.id, f.n);
  for (const j of lista) for (const p of j.partidos) for (const t of [p.l, p.v]) if (t.id && !equipos.has(t.id)) equipos.set(t.id, t.n);

  const datos = {
    id: g.id, n: g.n,
    dep: { id: d.id, n: d.n }, comp: { id: c.id, n: c.n }, cat: { id: k.id, n: k.n },
    actual: actual.jornada?.Id || null,
    clas: ecm.clasificacion(actual.clasificacionJornada),
    jornadas: lista,
  };
  return { datos, previo, fichero, equipos: [...equipos].map(([id, n]) => [id, n]) };
}

// ---------- Novedades entre la versión anterior y la nueva ----------

function novedades(previo, nuevo) {
  if (!previo) return [];
  const antes = new Map();
  for (const j of previo.jornadas) for (const p of j.partidos) antes.set(p.id, p);
  const limite = ahoraMadrid(14), ahora = ahoraMadrid();
  const ev = [];
  for (const j of nuevo.jornadas) for (const p of j.partidos) {
    const a = antes.get(p.id);
    if (!a || !p.l.id || !p.v.id) continue;
    const base = {
      grupo: nuevo.id, dep: nuevo.dep.n, comp: nuevo.comp.n, gn: nuevo.n, j: p.j, pid: p.id,
      l: { id: p.l.id, n: p.l.n }, v: { id: p.v.id, n: p.v.n },
    };
    if (p.ok && (!a.ok || a.gl !== p.gl || a.gv !== p.gv)) {
      ev.push({ ...base, tipo: a.ok ? 'corregido' : 'resultado', gl: p.gl, gv: p.gv, sets: p.sets });
    } else if (!p.ok && p.f > ahora && p.f <= limite && p.hora &&
      (a.f !== p.f || (a.campo?.d || '') !== (p.campo?.d || '') || (a.campo?.n || '') !== (p.campo?.n || ''))) {
      ev.push({ ...base, tipo: a.hora ? 'cambio' : 'horario', f: p.f, campo: p.campo });
    }
  }
  return ev;
}

// ---------- Principal ----------

async function main() {
  const t0 = Date.now();
  const catFile = path.join(DATA, 'catalog.json');
  const catPrevio = await leer(catFile);
  let modo = process.env.MODE || 'auto';
  if (modo === 'auto') {
    const edad = catPrevio ? Date.now() - Date.parse(catPrevio.full || catPrevio.upd) : Infinity;
    modo = edad > 20 * 3600e3 ? 'full' : 'light';
  }
  console.log(`Modo: ${modo}`);

  let cat;
  if (modo === 'full' || !catPrevio) {
    cat = await leerCatalogo();
  } else {
    cat = { temporada: catPrevio.temporada, deportes: catPrevio.deportes.map((d) => ({
      ...d, comps: d.comps.map((c) => ({ ...c, cats: c.cats.map((k) => ({ ...k, grupos: k.grupos.map((g) => ({ id: g.id, n: g.n })) })) })),
    })) };
  }

  const todos = gruposDe(cat);
  console.log(`${todos.length} grupos`);
  const eventos = [];
  let cambios = 0, fallos = 0;

  await enParalelo(todos, async (x) => {
    try {
      const { datos, previo, fichero, equipos } = await actualizarGrupo(x, modo === 'full');
      x.g.equipos = equipos;
      eventos.push(...novedades(previo, datos));
      // Solo se marca la hora si cambió algo de verdad.
      const sinHora = JSON.stringify({ ...datos, upd: undefined });
      const prevSinHora = previo ? JSON.stringify({ ...previo, upd: undefined }) : null;
      datos.upd = sinHora === prevSinHora ? previo.upd : new Date().toISOString();
      if (await escribir(fichero, datos)) cambios++;
    } catch (e) {
      fallos++;
      console.error(`Grupo ${x.g.id} (${x.c.n} ${x.g.n}): ${e.message}`);
      const viejo = catPrevio && gruposDe(catPrevio).find((y) => y.g.id === x.g.id);
      if (viejo) x.g.equipos = viejo.g.equipos;
    }
  });

  if (fallos === todos.length) throw new Error('No se pudo leer ningún grupo; no se tocan los datos.');

  // "upd" = última vez que cambió algún dato; "full" = último repaso completo.
  const ahoraIso = new Date().toISOString();
  const igual = catPrevio && JSON.stringify({ ...cat, upd: 0, full: 0 }) === JSON.stringify({ ...catPrevio, upd: 0, full: 0 });
  cat.upd = cambios || !igual || !catPrevio ? ahoraIso : catPrevio.upd;
  cat.full = modo === 'full' ? ahoraIso : (catPrevio?.full || ahoraIso);
  if (await escribir(catFile, cat)) cambios++;

  // Novedades recientes (para la pantalla de inicio de la app).
  const evFile = path.join(DATA, 'eventos.json');
  const evPrevios = (await leer(evFile)) || [];
  const marcados = eventos.map((e) => ({ ...e, t: new Date().toISOString() }));
  const hace10 = Date.now() - 10 * 864e5;
  await escribir(evFile, [...marcados, ...evPrevios].filter((e) => Date.parse(e.t) > hace10).slice(0, 300));

  console.log(`Grupos con cambios: ${cambios}, novedades: ${eventos.length}, fallos: ${fallos}, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  for (const e of eventos) console.log(' ·', e.tipo, e.l.n, e.gl ?? '', '-', e.gv ?? '', e.v.n, e.f || '');

  if (eventos.length) await enviarAvisos(eventos);

  if (process.env.GITHUB_OUTPUT) {
    await fs.appendFile(process.env.GITHUB_OUTPUT, `cambios=${cambios}\n`);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
