/* Juegos ECM · web app de resultados para familias (no oficial)
   Datos: docs/data (los genera GitHub Actions desde juegosdeportivos.ecmadrid.org) */
{
const CFG = window.APP_CONFIG || {};
const ESC_BASE = 'https://juegosdeportivos.ecmadrid.org';
const $app = document.getElementById('app');
const EMOJI = { 'BALONCESTO': '🏀', 'FÚTBOL SALA': '⚽', 'VOLEIBOL': '🏐' };

// ---------- Utilidades ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/["']/g, '').trim();
const MIN = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'en']);
function bonito(n) {
  return String(n || '').toLowerCase().split(/(\s+)/).map((w, i) =>
    /^\s+$/.test(w) || (i > 0 && MIN.has(w)) ? w : w.replace(/^(["'(]?)(\p{L})/u, (_, a, b) => a + b.toUpperCase())).join('')
    .replace(/"(\p{L})"/gu, (_, l) => l.toUpperCase())
    .replace(/\b(Fesd|Ss|Ies|Ceip|Fec)\b/g, (m) => m.toUpperCase());
}
const leerLS = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const guardarLS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const esIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const instalada = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function toast(t) {
  const el = document.getElementById('aviso');
  el.textContent = t; el.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), 3200);
}

// Fechas: ECM da "YYYY-MM-DDTHH:MM" en hora de Madrid.
const hoyStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const ahoraStr = () => { const d = new Date(); return `${hoyStr()}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const aFecha = (s) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
function diaRel(f) {
  const d = aFecha(f), h = aFecha(hoyStr());
  const dif = Math.round((d - h) / 864e5);
  if (dif === 0) return 'Hoy';
  if (dif === 1) return 'Mañana';
  if (dif === -1) return 'Ayer';
  const t = d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' });
  return t.charAt(0).toUpperCase() + t.slice(1);
}
function diaCorto(f) {
  const r = diaRel(f);
  if (r === 'Hoy' || r === 'Mañana' || r === 'Ayer') return r;
  const d = aFecha(f);
  const t = `${d.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '')} ${d.getDate()} ${d.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')}`;
  return t.charAt(0).toUpperCase() + t.slice(1);
}
const hora = (p) => (p.hora ? p.f.slice(11, 16) : 'hora por confirmar');
function haceRato(iso) {
  if (!iso) return '';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return 'ahora mismo';
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} días`;
}
function mapa(c) {
  if (!c) return '';
  const q = encodeURIComponent(`${c.d}, Madrid`);
  const url = esIOS
    ? `https://maps.apple.com/?q=${q}${c.lat ? `&ll=${c.lat},${c.lon}` : ''}`
    : `https://www.google.com/maps/search/?api=1&query=${c.lat ? `${c.lat},${c.lon}` : q}`;
  return `<a href="${url}" target="_blank" rel="noopener">${esc(bonito(c.d))}</a>`;
}

function escudo(e, nombre, grande) {
  const ini = esc(bonito(nombre).replace(/["']/g, '').split(/\s+/).filter((w) => w.length > 2 || /^[A-Z]$/.test(w)).slice(0, 2).map((w) => w[0]).join('') || '·');
  const cls = `esc${grande ? ' g' : ''}`;
  if (!e) return `<span class="${cls} ini" aria-hidden="true">${ini}</span>`;
  return `<img class="${cls}" src="${esc(ESC_BASE + encodeURI(e))}" alt="" loading="lazy" data-ini="${ini}" onerror="this.outerHTML='<span class=&quot;${cls} ini&quot; aria-hidden=&quot;true&quot;>'+this.dataset.ini+'</span>'">`;
}

// ---------- Datos ----------
const estado = { cat: null, grupos: new Map(), eventos: [], hijos: leerLS('ecm.hijos', []) };

async function getJSON(url, fresco) {
  const r = await fetch(url + (fresco ? `?t=${Date.now()}` : ''), { cache: fresco ? 'no-store' : 'no-cache' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
async function cargarCatalogo(fresco) { estado.cat = await getJSON('data/catalog.json', fresco); return estado.cat; }
async function cargarGrupo(id, fresco) {
  if (!fresco && estado.grupos.has(id)) return estado.grupos.get(id);
  const g = await getJSON(`data/g/${id}.json`, fresco);
  estado.grupos.set(id, g); return g;
}
async function cargarEventos(fresco) { try { estado.eventos = await getJSON('data/eventos.json', fresco); } catch { estado.eventos = []; } }

function guardarHijos() { guardarLS('ecm.hijos', estado.hijos); sincronizarAvisos(); }

// Si un equipo pasa a otro grupo (2.ª fase), se busca por su id en el catálogo.
function ubicarEquipo(idEquipo) {
  for (const d of estado.cat?.deportes || []) for (const c of d.comps) for (const k of c.cats) for (const g of k.grupos)
    if ((g.equipos || []).some(([id]) => id === idEquipo)) return { d, c, k, g };
  return null;
}
function revisarGrupos() {
  let cambio = false;
  for (const h of estado.hijos) {
    const u = ubicarEquipo(h.equipo.id);
    if (u && u.g.id !== h.grupo.id) { h.grupo = { id: u.g.id, n: u.g.n }; cambio = true; }
  }
  if (cambio) guardarLS('ecm.hijos', estado.hijos);
}

function partidosDe(g, idEq) {
  const out = [];
  for (const j of g.jornadas) for (const p of j.partidos) if (p.l.id === idEq || p.v.id === idEq) out.push(p);
  return out.sort((a, b) => a.f.localeCompare(b.f));
}
function resultadoPara(p, idEq) {
  if (!p.ok) return null;
  const mios = p.l.id === idEq ? p.gl : p.gv, suyos = p.l.id === idEq ? p.gv : p.gl;
  return mios > suyos ? 'V' : mios < suyos ? 'D' : 'E';
}
function proximo(g, idEq) {
  const ps = partidosDe(g, idEq).filter((p) => !p.ok && p.l.id && p.v.id);
  const hoy = hoyStr();
  return ps.find((p) => p.f.slice(0, 10) >= hoy) || null;
}
function aplazados(g, idEq) {
  const hoy = hoyStr();
  return partidosDe(g, idEq).filter((p) => !p.ok && p.l.id && p.v.id && p.f.slice(0, 10) < hoy);
}
const etiquetaPuntos = (dep) => (/VOLEI/i.test(dep) ? ['SF', 'SC'] : /BALON/i.test(dep) ? ['PF', 'PC'] : ['GF', 'GC']);

// ---------- Piezas de interfaz ----------
function filaPartido(p, idEq, conJornada) {
  const mio = (t) => t.id === idEq;
  if (!p.v.id || !p.l.id) {
    const t = p.l.id ? p.l : p.v;
    return `<li class="partido"><div class="eq${mio(t) ? ' mio' : ''}">${escudo(t.e, t.n)}<span>${esc(bonito(t.n))}</span></div><div class="marcador pend">Descansa</div><div></div></li>`;
  }
  const r = resultadoPara(p, idEq);
  const marc = p.ok
    ? `<div class="marcador">${p.gl}–${p.gv}${p.sets ? `<div class="sets">${esc(p.sets.join(' · '))}</div>` : ''}</div>`
    : `<div class="marcador pend">${esc(diaCorto(p.f))}<br>${esc(p.hora ? p.f.slice(11, 16) : 'hora ?')}</div>`;
  const info = [];
  if (conJornada) info.push(`Jornada ${p.j}`);
  if (p.ok) info.push(esc(diaRel(p.f)));
  if (!p.ok && p.st && !/pendiente/i.test(p.st)) info.push(`<b>${esc(p.st)}</b>`);
  if (p.ok && p.st && !/sin incidencias/i.test(p.st)) info.push(esc(p.st));
  if (!p.ok && p.campo) info.push(`${p.campo.n ? esc(bonito(p.campo.n)) + ' · ' : ''}${mapa(p.campo)}`);
  return `<li class="partido${r ? '' : ''}${idEq && (mio(p.l) || mio(p.v)) && !conJornada ? '' : ''}">
    <div class="eq${mio(p.l) ? ' mio' : ''}">${escudo(p.l.e, p.l.n)}<span>${esc(bonito(p.l.n))}</span></div>
    ${marc}
    <div class="eq vis${mio(p.v) ? ' mio' : ''}">${escudo(p.v.e, p.v.n)}<span>${esc(bonito(p.v.n))}</span></div>
    ${info.length ? `<div class="info">${r ? `<span class="res ${r}">${r}</span>` : ''}${info.join('<span aria-hidden="true">·</span>')}</div>` : ''}
  </li>`;
}

function tablaClas(g, idEq) {
  if (!g.clas?.length) return '<div class="vacio">Aún no hay clasificación.</div>';
  const conE = g.clas.some((f) => f.e2 > 0) || /F[ÚU]TBOL/i.test(g.dep.n);
  return `<table class="clas"><thead><tr><th>#</th><th style="text-align:left">Equipo</th><th>PJ</th><th>G</th>${conE ? '<th>E</th>' : ''}<th>P</th><th>Dif</th><th>Pts</th></tr></thead><tbody>
  ${g.clas.map((f) => `<tr class="${f.id === idEq ? 'mio' : ''}"><td class="n">${f.pos}</td>
    <td class="eq"><div>${escudo(f.e, f.n)}<span>${esc(bonito(f.n))}</span></div></td>
    <td>${f.pj}</td><td>${f.g}</td>${conE ? `<td>${f.e2}</td>` : ''}<td>${f.p}</td><td>${f.dif > 0 ? '+' : ''}${f.dif}</td><td class="pts">${f.pts}</td></tr>`).join('')}
  </tbody></table>`;
}

const SVG_COMPARTIR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M7.5 7.5 12 3l4.5 4.5M6 11H5v10h14V11h-1"/></svg>';
const SVG_MAS = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/></svg>';

function bloqueInstalar(cerrable) {
  if (instalada()) return '';
  if (cerrable && leerLS('ecm.instalarCerrado', false)) return '';
  if (esIOS) {
    return `<section class="instalar"><h3>Ponla en tu pantalla de inicio</h3>
      <ol><li>Ábrela en <b>Safari</b> (si vienes de WhatsApp, toca el icono de Safari o «Abrir en el navegador»).</li>
      <li>Toca <b>Compartir</b> ${SVG_COMPARTIR}.</li>
      <li>Elige <b>Añadir a pantalla de inicio</b> ${SVG_MAS}.</li>
      <li>Ábrela desde el icono nuevo. Así funcionan los avisos.</li></ol>
      ${cerrable ? '<button class="btn cerrar" data-acc="cerrar-instalar">Ahora no</button>' : ''}</section>`;
  }
  if (estado.promptInstalar) {
    return `<section class="instalar"><h3>Instálala en tu móvil</h3><p style="margin:0 0 10px">Tendrás un icono propio y los avisos de resultados.</p>
      <button class="btn" style="background:#fff;color:var(--coral)" data-acc="instalar">Instalar</button>
      ${cerrable ? ' <button class="btn cerrar" data-acc="cerrar-instalar">Ahora no</button>' : ''}</section>`;
  }
  return '';
}

// ---------- Pantallas ----------
async function vistaInicio() {
  if (!estado.hijos.length) {
    $app.innerHTML = `${bloqueInstalar(false)}
      <section class="hero">
        <svg class="balon" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" fill="none" stroke="#fff" stroke-width="5"/><path d="M50 4v92M4 50h92M18 18c18 14 18 50 0 64M82 18c-18 14-18 50 0 64" fill="none" stroke="#fff" stroke-width="5"/></svg>
        <h1>Los partidos de tus hijos, al día</h1>
        <p>Resultados, horarios, campos y clasificaciones de los Juegos Deportivos de Escuelas Católicas de Madrid. Con avisos cuando hay un resultado nuevo.</p>
        <a class="btn" href="#anadir">Añadir a mi hijo o hija</a>
      </section>
      <p class="pie">App no oficial hecha por familias. Los datos salen de la web pública de Escuelas Católicas de Madrid.</p>`;
    return;
  }
  const grupos = await Promise.all(estado.hijos.map((h) => cargarGrupo(h.grupo.id).catch(() => null)));
  const tarjetas = estado.hijos.map((h, i) => {
    const g = grupos[i];
    if (!g) return `<article class="card"><div class="dentro"><h3>${esc(h.nombre)}</h3><p class="sub">No encuentro los datos de su grupo. Prueba a actualizar.</p></div></article>`;
    const fila = g.clas.find((f) => f.id === h.equipo.id);
    const ps = partidosDe(g, h.equipo.id);
    const jugados = ps.filter((p) => p.ok);
    const ult = jugados[jugados.length - 1];
    const prox = proximo(g, h.equipo.id);
    const racha = jugados.slice(-5).map((p) => resultadoPara(p, h.equipo.id));
    const rival = prox && (prox.l.id === h.equipo.id ? prox.v : prox.l);
    const enCasa = prox && prox.l.id === h.equipo.id;
    const d = prox ? aFecha(prox.f) : null;
    return `<article class="card">
      <a class="hijo-cab" href="#hijo-${i}">
        ${fila ? `<div class="pos"><b>${fila.pos}.º</b>de ${g.clas.length} · ${fila.pts} pts</div>` : ''}
        <h2>${esc(h.nombre)}</h2>
        <div class="equipo">${escudo(g.clas.find((f) => f.id === h.equipo.id)?.e || ps[0]?.[ps[0]?.l.id === h.equipo.id ? 'l' : 'v']?.e, h.equipo.n)}<span>${esc(bonito(h.equipo.n))}</span></div>
        <div class="meta">${EMOJI[g.dep.n] || ''} ${esc(bonito(g.dep.n))} · ${esc(bonito(g.comp.n))} · ${esc(g.n)}</div>
      </a>
      ${prox ? `<div class="prox">
        <div class="dia"><small>${esc(d.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', ''))}</small><b>${d.getDate()}</b><span>${esc(d.toLocaleDateString('es-ES', { month: 'short' }).replace('.', ''))}</span></div>
        <div><div class="etq">${esc(diaRel(prox.f))} · ${esc(hora(prox))} · ${enCasa ? 'en casa' : 'fuera'}</div>
          <div class="rival">${escudo(rival.e, rival.n)}<span>contra ${esc(bonito(rival.n))}</span></div>
          ${prox.campo ? `<div class="lugar">${prox.campo.n ? esc(bonito(prox.campo.n)) + ' · ' : ''}${mapa(prox.campo)}</div>` : ''}</div>
      </div>` : '<div class="dentro sub">No hay más partidos en el calendario por ahora.</div>'}
      ${ult ? `<div class="fila-ult"><span class="res ${resultadoPara(ult, h.equipo.id)}">${resultadoPara(ult, h.equipo.id)}</span>
        <span class="txt">Último: ${esc(bonito(ult.l.n))} <b>${ult.gl}–${ult.gv}</b> ${esc(bonito(ult.v.n))}</span></div>` : ''}
      ${racha.length > 1 ? `<div class="fila-ult"><span class="txt sub">Últimos partidos</span><span class="racha">${racha.map((r) => `<span class="res ${r}">${r}</span>`).join('')}</span></div>` : ''}
    </article>`;
  }).join('');

  const misEquipos = new Set(estado.hijos.map((h) => h.equipo.id));
  const nov = estado.eventos.filter((e) => misEquipos.has(e.l.id) || misEquipos.has(e.v.id)).slice(0, 6);
  $app.innerHTML = `${bloqueInstalar(true)}${tarjetas}
    ${nov.length ? `<h3 style="margin:22px 4px 10px">Novedades</h3><div class="card">${nov.map((e) => `<div class="nov">
      <span>${EMOJI[e.dep] || '🏅'}</span><div><div>${e.tipo === 'resultado' || e.tipo === 'corregido'
        ? `${esc(bonito(e.l.n))} <b>${e.gl}–${e.gv}</b> ${esc(bonito(e.v.n))}${e.tipo === 'corregido' ? ' (corregido)' : ''}`
        : `${e.tipo === 'cambio' ? 'Cambio de horario' : 'Horario confirmado'}: ${esc(bonito(e.l.n))} – ${esc(bonito(e.v.n))}, ${esc(diaRel(e.f))} ${esc(e.f.slice(11, 16))}`}</div>
      <div class="cuando">Jornada ${e.j} · ${esc(haceRato(e.t))}</div></div></div>`).join('')}</div>` : ''}
    <a class="btn sec ancho" href="#anadir" style="margin-top:8px">Añadir otro hijo o hija</a>
    <p class="pie">Últimos cambios en los datos ${esc(haceRato(estado.cat?.upd))}. App no oficial; datos de la web pública de Escuelas Católicas de Madrid.</p>`;
}

async function vistaHijo(i, pestana = estado.pestana || 'partidos') {
  const h = estado.hijos[i];
  if (!h) return ir('#inicio');
  const g = await cargarGrupo(h.grupo.id);
  estado.pestana = pestana;
  const idEq = h.equipo.id;
  let cuerpo = '';
  if (pestana === 'partidos') {
    const ps = partidosDe(g, idEq);
    const pend = aplazados(g, idEq);
    cuerpo = `<div class="card"><ul class="partidos">${ps.map((p) => filaPartido(p, idEq, true)).join('') || '<li class="vacio">Sin partidos todavía.</li>'}</ul></div>
      ${pend.length ? `<p class="sub" style="margin:0 4px 12px">${pend.length === 1 ? 'Hay 1 partido' : `Hay ${pend.length} partidos`} con la fecha pasada y sin resultado todavía (aplazado o pendiente de acta).</p>` : ''}`;
  } else if (pestana === 'clasificacion') {
    const [f, c] = etiquetaPuntos(g.dep.n);
    const fila = g.clas.find((x) => x.id === idEq);
    cuerpo = `<div class="card">${tablaClas(g, idEq)}</div>
      ${fila ? `<p class="sub" style="margin:0 4px 12px">${esc(bonito(h.equipo.n))}: ${fila.a} ${f} y ${fila.c} ${c}. Victoria 2 puntos, empate 1, derrota 0 (según la web de ECM).</p>` : ''}`;
  } else {
    const js = g.jornadas;
    let k = estado.jornadaSel?.[g.id];
    if (k == null) { k = js.findIndex((j) => j.id === g.actual); if (k < 0) k = js.length - 1; }
    k = Math.max(0, Math.min(js.length - 1, k));
    const j = js[k];
    cuerpo = j ? `<div class="card"><div class="selj">
        <button class="ico" data-acc="jornada" data-k="${k - 1}" ${k === 0 ? 'disabled' : ''} aria-label="Jornada anterior"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>
        <div style="text-align:center"><b>Jornada ${j.num}</b><div class="sub">${esc(diaRel(j.f + 'T00:00'))}</div></div>
        <button class="ico" data-acc="jornada" data-k="${k + 1}" ${k === js.length - 1 ? 'disabled' : ''} aria-label="Jornada siguiente"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button>
      </div><ul class="partidos">${j.partidos.map((p) => filaPartido(p, idEq, false)).join('')}</ul></div>` : '<div class="vacio">Sin jornadas.</div>';
  }
  const tab = (id, t) => `<button role="tab" aria-selected="${pestana === id}" data-acc="pestana" data-p="${id}">${t}</button>`;
  $app.innerHTML = `<a class="volver" href="#inicio">‹ Inicio</a>
    <div class="det-cab">${escudo(g.clas.find((f) => f.id === idEq)?.e, h.equipo.n, true)}
      <div><h1 style="font-size:30px">${esc(h.nombre)}</h1><div class="sub">${esc(bonito(h.equipo.n))} · ${esc(bonito(g.dep.n))} · ${esc(bonito(g.comp.n))} · ${esc(g.n)}</div></div></div>
    <div class="pestanas" role="tablist">${tab('partidos', 'Sus partidos')}${tab('clasificacion', 'Clasificación')}${tab('jornada', 'Jornadas')}</div>
    ${cuerpo}
    <p class="pie">Datos actualizados ${esc(haceRato(g.upd))}.</p>`;
  $app.dataset.hijo = i;
}

// ----- Asistente para añadir un hijo -----
const nuevo = {};
async function vistaAnadir(paso = 1) {
  if (!estado.cat) await cargarCatalogo();
  const atras = paso > 1 ? `<button class="volver" style="border:0;background:none;padding:0" data-acc="paso" data-n="${paso - 1}">‹ Atrás</button>` : '<a class="volver" href="#inicio">‹ Cancelar</a>';
  if (paso === 1) {
    $app.innerHTML = `${atras}<div class="paso">Paso 1 de 4</div><h1>¿Cómo se llama?</h1>
      <p class="sub">Solo se guarda en este móvil.</p>
      <form data-form="nombre" style="margin-top:14px"><input class="campo" id="nombre" autocomplete="off" autocapitalize="words" maxlength="30" placeholder="Nombre" value="${esc(nuevo.nombre || '')}" required>
      <button class="btn ancho" style="margin-top:12px">Siguiente</button></form>`;
    setTimeout(() => document.getElementById('nombre')?.focus(), 50);
  } else if (paso === 2) {
    $app.innerHTML = `${atras}<div class="paso">Paso 2 de 4</div><h1>¿Qué deporte juega ${esc(nuevo.nombre)}?</h1>
      <div class="opciones deportes">${estado.cat.deportes.map((d) => `<button class="opcion" data-acc="deporte" data-id="${d.id}"><span class="emo">${EMOJI[d.n] || '🏅'}</span>${esc(bonito(d.n))}</button>`).join('')}</div>`;
  } else if (paso === 3) {
    const d = estado.cat.deportes.find((x) => x.id === nuevo.dep);
    $app.innerHTML = `${atras}<div class="paso">Paso 3 de 4</div><h1>¿En qué categoría?</h1>
      <div class="opciones">${d.comps.map((c) => `<button class="opcion" data-acc="comp" data-id="${c.id}"><span><b>${esc(bonito(c.n))}</b><span class="sub">${c.cats.reduce((n, k) => n + k.grupos.length, 0)} grupos</span></span></button>`).join('')}</div>`;
  } else if (paso === 4) {
    $app.innerHTML = `${atras}<div class="paso">Paso 4 de 4</div><h1>Busca su colegio</h1>
      <input class="campo" id="buscar" type="search" autocomplete="off" placeholder="Por ejemplo: Calasancio" style="margin-top:14px" value="${esc(nuevo.busca || '')}">
      <div class="opciones" id="resultados"></div>`;
    const inp = document.getElementById('buscar');
    inp.addEventListener('input', () => { nuevo.busca = inp.value; pintarEquipos(); });
    pintarEquipos();
    setTimeout(() => inp.focus(), 50);
  }
}
function pintarEquipos() {
  const d = estado.cat.deportes.find((x) => x.id === nuevo.dep);
  const c = d.comps.find((x) => x.id === nuevo.comp);
  const q = norm(nuevo.busca);
  const todos = [];
  for (const k of c.cats) for (const g of k.grupos) for (const [id, n] of g.equipos || []) todos.push({ id, n, g, k });
  const vis = (q ? todos.filter((t) => norm(t.n).includes(q)) : todos).sort((a, b) => a.n.localeCompare(b.n, 'es'));
  document.getElementById('resultados').innerHTML = vis.length
    ? vis.slice(0, 80).map((t) => `<button class="opcion" data-acc="equipo" data-id="${t.id}" data-g="${t.g.id}"><span><b>${esc(bonito(t.n))}</b><span class="sub">${esc(t.g.n)}${c.cats.length > 1 ? ' · ' + esc(bonito(t.k.n)) : ''}</span></span></button>`).join('')
    : `<div class="vacio">No encuentro ningún equipo con «${esc(nuevo.busca)}» en ${esc(bonito(c.n))}.</div>`;
}
function terminarAnadir(idEq, idGr) {
  const d = estado.cat.deportes.find((x) => x.id === nuevo.dep);
  const c = d.comps.find((x) => x.id === nuevo.comp);
  let gr, cat, nombreEq;
  for (const k of c.cats) for (const g of k.grupos) if (g.id === idGr) { gr = g; cat = k; nombreEq = (g.equipos.find(([id]) => id === idEq) || [])[1]; }
  estado.hijos.push({ nombre: nuevo.nombre.trim(), dep: { id: d.id, n: d.n }, comp: { id: c.id, n: c.n }, cat: { id: cat.id, n: cat.n }, grupo: { id: gr.id, n: gr.n }, equipo: { id: idEq, n: nombreEq } });
  guardarHijos();
  for (const k of Object.keys(nuevo)) delete nuevo[k];
  const s = avisosEstado();
  ir(s === 'listo' ? '#avisos' : '#inicio');
}

// ----- Ajustes y avisos -----
function avisosEstado() {
  if (!CFG.vapidPublicKey || !CFG.subsUrl) return 'sin-configurar';
  if (esIOS && !instalada()) return 'instala-primero';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'no-soportado';
  if (Notification.permission === 'denied') return 'denegado';
  if (Notification.permission === 'granted' && leerLS('ecm.avisos', false)) return 'activos';
  return 'listo';
}
const TEXTO_AVISOS = {
  'sin-configurar': 'Los avisos aún no están configurados en esta app.',
  'instala-primero': 'En iPhone los avisos solo funcionan con la app añadida a la pantalla de inicio (iOS 16.4 o posterior). Añádela y ábrela desde el icono.',
  'no-soportado': 'Este navegador no admite avisos. Prueba con Safari en iPhone o Chrome en Android.',
  denegado: 'Has bloqueado los avisos. Para activarlos ve a Ajustes del móvil › Notificaciones › Juegos ECM.',
  activos: 'Te avisaremos de resultados nuevos y de horarios confirmados o cambiados de los equipos de tus hijos.',
  listo: 'Recibe un aviso cuando se publique un resultado o se confirme o cambie un horario.',
};

function vistaAvisos() {
  $app.innerHTML = `<a class="volver" href="#inicio">‹ Inicio</a><h1>¿Quieres avisos?</h1>
    <p>${esc(TEXTO_AVISOS[avisosEstado()])}</p>
    <button class="btn ancho" data-acc="activar-avisos">Activar avisos</button>
    <a class="btn sec ancho" style="margin-top:10px" href="#inicio">Ahora no</a>`;
}

function vistaAjustes() {
  const s = avisosEstado();
  $app.innerHTML = `<a class="volver" href="#inicio">‹ Inicio</a><h1 style="margin-bottom:14px">Ajustes</h1>
    ${bloqueInstalar(false)}
    <div class="card lista-ajustes"><div class="fila"><div class="txt"><b>Avisos</b> <span class="estado-avisos${s === 'activos' ? ' on' : ''}">${s === 'activos' ? 'Activados' : 'Desactivados'}</span>
      <div class="sub">${esc(TEXTO_AVISOS[s])}</div></div></div>
      ${s === 'listo' ? '<div class="fila"><button class="btn ancho" data-acc="activar-avisos">Activar avisos</button></div>' : ''}
      ${s === 'activos' ? '<div class="fila"><button class="btn sec ancho" data-acc="probar-avisos">Probar un aviso</button><button class="btn peligro" data-acc="desactivar-avisos">Desactivar</button></div>' : ''}
    </div>
    <h3 style="margin:20px 4px 10px">Mis hijos</h3>
    <div class="card lista-ajustes">${estado.hijos.map((h, i) => `<div class="fila"><div class="txt"><b>${esc(h.nombre)}</b><div class="sub">${esc(bonito(h.equipo.n))} · ${esc(bonito(h.comp.n))} · ${esc(h.grupo.n)}</div></div>
      <button class="btn peligro" data-acc="borrar" data-i="${i}" aria-label="Quitar a ${esc(h.nombre)}">Quitar</button></div>`).join('') || '<div class="vacio">Todavía no has añadido a nadie.</div>'}
      <div class="fila"><a class="btn sec ancho" href="#anadir">Añadir hijo o hija</a></div></div>
    <h3 style="margin:20px 4px 10px">Compartir</h3>
    <div class="card dentro"><p style="margin-top:0">Pásala al grupo de WhatsApp de la clase: cada familia añade a sus hijos en su móvil.</p>
      <button class="btn ancho" data-acc="compartir">Compartir la app</button></div>
    <p class="pie">App no oficial y gratuita, hecha por familias. Los datos salen de la web pública de los Juegos Deportivos de Escuelas Católicas de Madrid y se actualizan cada 20 minutos. Los nombres de tus hijos solo se guardan en este móvil.</p>`;
}

async function registroSW() {
  if (!('serviceWorker' in navigator)) return null;
  return navigator.serviceWorker.ready;
}
function claveB64(b64) {
  const p = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}
async function enviarSuscripcion(sub) {
  const equipos = [...new Set(estado.hijos.map((h) => h.equipo.id))];
  const r = await fetch(CFG.subsUrl.replace(/\/$/, '') + '/subscribe', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscription: sub.toJSON(), equipos }),
  });
  if (!r.ok) throw new Error('No se pudo guardar la suscripción');
}
async function activarAvisos() {
  const s = avisosEstado();
  if (s !== 'listo' && s !== 'activos') { toast(TEXTO_AVISOS[s]); return; }
  try {
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast('No se han activado los avisos'); return render(); }
    const reg = await registroSW();
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: claveB64(CFG.vapidPublicKey) });
    await enviarSuscripcion(sub);
    guardarLS('ecm.avisos', true);
    toast('Avisos activados');
  } catch (e) {
    console.error(e); toast('No se pudieron activar los avisos. Inténtalo de nuevo.');
  }
  ir(location.hash === '#avisos' ? '#inicio' : location.hash);
}
async function desactivarAvisos() {
  try {
    const reg = await registroSW();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await fetch(CFG.subsUrl.replace(/\/$/, '') + '/unsubscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
      await sub.unsubscribe();
    }
  } catch {}
  guardarLS('ecm.avisos', false);
  toast('Avisos desactivados'); render();
}
async function sincronizarAvisos() {
  if (avisosEstado() !== 'activos') return;
  try { const sub = await (await registroSW()).pushManager.getSubscription(); if (sub) await enviarSuscripcion(sub); } catch {}
}
async function probarAviso() {
  const reg = await registroSW();
  reg.showNotification('⚽ Así se verán los avisos', { body: 'Calasancio A 11 – 1 Claret D · Jornada 2', icon: 'icons/icon-192.png', tag: 'prueba' });
}

// ---------- Navegación ----------
function ir(h) { if (location.hash === h) render(); else location.hash = h; }
async function render() {
  const h = location.hash || '#inicio';
  delete $app.dataset.hijo;
  try {
    if (!estado.cat) { await cargarCatalogo(); revisarGrupos(); }
    let m;
    if ((m = h.match(/^#hijo-(\d+)$/))) await vistaHijo(+m[1]);
    else if ((m = h.match(/^#equipo-([\d-]+)$/))) {
      const ids = m[1].split('-').map(Number);
      const i = estado.hijos.findIndex((x) => ids.includes(x.equipo.id));
      return ir(i >= 0 ? `#hijo-${i}` : '#inicio');
    } else if (h === '#anadir') await vistaAnadir(1);
    else if (h === '#ajustes') vistaAjustes();
    else if (h === '#avisos') vistaAvisos();
    else await vistaInicio();
  } catch (e) {
    console.error(e);
    $app.innerHTML = '<div class="vacio">No se pudieron cargar los datos. Comprueba la conexión y toca actualizar.</div>';
  }
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', render);

document.addEventListener('submit', (ev) => {
  const f = ev.target.closest('form[data-form]');
  if (!f) return;
  ev.preventDefault();
  const v = document.getElementById('nombre').value.trim();
  if (!v) return;
  nuevo.nombre = v; vistaAnadir(2);
});

document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-acc]');
  if (!b) return;
  const a = b.dataset.acc;
  if (a === 'paso') vistaAnadir(+b.dataset.n);
  else if (a === 'deporte') { nuevo.dep = +b.dataset.id; const d = estado.cat.deportes.find((x) => x.id === nuevo.dep); if (d.comps.length === 1) { nuevo.comp = d.comps[0].id; vistaAnadir(4); } else vistaAnadir(3); }
  else if (a === 'comp') { nuevo.comp = +b.dataset.id; vistaAnadir(4); }
  else if (a === 'equipo') terminarAnadir(+b.dataset.id, +b.dataset.g);
  else if (a === 'pestana') { const i = +$app.dataset.hijo; vistaHijo(i, b.dataset.p); }
  else if (a === 'jornada') { const i = +$app.dataset.hijo; const g = estado.grupos.get(estado.hijos[i].grupo.id); estado.jornadaSel = { ...(estado.jornadaSel || {}), [g.id]: +b.dataset.k }; vistaHijo(i, 'jornada'); }
  else if (a === 'borrar') { const i = +b.dataset.i; if (b.dataset.seguro) { estado.hijos.splice(i, 1); guardarHijos(); vistaAjustes(); } else { b.dataset.seguro = '1'; b.textContent = '¿Seguro?'; } }
  else if (a === 'activar-avisos') activarAvisos();
  else if (a === 'desactivar-avisos') desactivarAvisos();
  else if (a === 'probar-avisos') probarAviso();
  else if (a === 'cerrar-instalar') { guardarLS('ecm.instalarCerrado', true); render(); }
  else if (a === 'instalar' && estado.promptInstalar) { estado.promptInstalar.prompt(); estado.promptInstalar = null; render(); }
  else if (a === 'compartir') {
    const url = location.href.split('#')[0];
    const texto = 'App para ver resultados, horarios y clasificaciones de los Juegos Deportivos de Escuelas Católicas (iPhone y Android). Ábrela y añádela a la pantalla de inicio:';
    try {
      if (navigator.share) await navigator.share({ title: 'Juegos ECM', text: texto, url });
      else { await navigator.clipboard.writeText(`${texto} ${url}`); toast('Enlace copiado'); }
    } catch {}
  }
});

document.getElementById('btnRecargar').addEventListener('click', async (ev) => {
  const b = ev.currentTarget; b.classList.add('girando');
  try {
    await cargarCatalogo(true); revisarGrupos();
    estado.grupos.clear();
    await Promise.all([...new Set(estado.hijos.map((h) => h.grupo.id))].map((id) => cargarGrupo(id, true)));
    await cargarEventos(true);
    await render(); toast('Datos al día');
  } catch { toast('Sin conexión'); }
  b.classList.remove('girando');
});

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); estado.promptInstalar = e; if (!location.hash || location.hash === '#inicio' || location.hash === '#ajustes') render(); });

// Al volver a la app, refresca si han pasado más de 10 minutos.
let ultimo = Date.now();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && Date.now() - ultimo > 600000) {
    ultimo = Date.now(); document.getElementById('btnRecargar').click();
  }
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then((r) => r.update()).catch(() => {});
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.url) location.hash = new URL(e.data.url, location.href).hash; });
}

cargarEventos().then(render);
}
