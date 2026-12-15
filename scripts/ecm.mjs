// Cliente de la web pública de resultados de Escuelas Católicas de Madrid
// (https://juegosdeportivos.ecmadrid.org). Solo usa las mismas llamadas que hace
// la página pública de "Resultados" y "Clasificación", sin iniciar sesión.

export const BASE = (process.env.ECM_BASE || 'https://juegosdeportivos.ecmadrid.org').replace(/\/$/, '');

const UA = process.env.ECM_USER_AGENT ||
  'JuegosECM/1.0 (web app de familias; consulta resultados publicos)';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(path, { text = false } = {}) {
  let last;
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(BASE + path, {
        headers: { 'User-Agent': UA, Accept: text ? 'text/html' : 'application/json' },
        signal: AbortSignal.timeout(25000),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status} en ${path}`);
      return text ? await r.text() : await r.json();
    } catch (e) {
      last = e;
      await sleep(800 * (i + 1) ** 2);
    }
  }
  throw last;
}

// Lee de la página de resultados la temporada activa y la lista de deportes.
export async function leerPortada() {
  const html = await get('/Resultados/ResultadosTemporada', { text: true });
  const temporadas = [...html.matchAll(/\{"Id":(\d+),"Nombre":"(TEMPORADA [^"]+)"[^{}]*?"Activa":(true|false)/g)]
    .map((m) => ({ id: +m[1], nombre: m[2], activa: m[3] === 'true' }));
  let temporada = temporadas.find((t) => t.activa) || temporadas[0];
  if (process.env.TEMPORADA) temporada = { id: +process.env.TEMPORADA, nombre: `Temporada ${process.env.TEMPORADA}` };
  if (!temporada) throw new Error('No encuentro la temporada activa en la web de ECM');

  const deportes = [];
  for (const m of html.matchAll(/\{"Id":(\d+),"Nombre":"((?:[^"\\]|\\.)+)","RegistroDisponible"/g)) {
    deportes.push({ id: +m[1], nombre: JSON.parse(`"${m[2]}"`) });
  }
  if (!deportes.length) throw new Error('No encuentro la lista de deportes en la web de ECM');
  return { temporada, deportes };
}

const lista = (r) => (r?.data || []).filter((x) => x && x.Id);

export const competiciones = (idDeporte, idTemporada) =>
  get(`/api/CompeticionesPorDeporte?action=ObtenerCompeticionesDeporteListado&IdDeporte=${idDeporte}&IdTemporada=${idTemporada}&soloActivas=true`).then(lista);

export const categorias = (idCompeticion) =>
  get(`/api/CategoriasPorCompeticion?action=ObtenerCategoriasCompeticionListado&IdCompeticion=${idCompeticion}`).then(lista);

export const grupos = (idCategoria, idCompeticion) =>
  get(`/api/GruposPorCategoria?action=ObtenerGruposCategoriaListado&IdCategoria=${idCategoria}&IdCompeticion=${idCompeticion}`).then(lista);

// Devuelve { previous, jornada, next, clasificacionJornada } de una jornada (0 = la actual).
export async function jornada(idGrupo, idDeporte, idJornada = 0) {
  const r = await get(`/Clasificaciones/ObtenerClasificacionJornadaGrupo?IdGrupo=${idGrupo}&IdJornada=${idJornada}&IdDeporte=${idDeporte}&IdEquipo=0`);
  return typeof r === 'string' ? JSON.parse(r) : r;
}

// ---------- Normalización a un formato pequeño para la app ----------

const limpio = (s) => (s || '').toString().trim();

export function partido(m) {
  const estado = limpio(m.EstadoPartido);
  const idEstado = m.IdEstadoPartido ?? 0;
  const gl = m.ResultadoEquipoLocal, gv = m.ResultadoEquipoVisitante;
  const jugado = idEstado !== 0 && !/pendiente|aplaz|suspend/i.test(estado) && gl != null && gv != null;
  const sets = [1, 2, 3, 4, 5].map((i) => limpio(m['ResultadoParcial' + i])).filter(Boolean);
  const cj = m.CampoJuego || {};
  const fecha = limpio(m.FechaHora).slice(0, 16);
  const p = {
    id: m.Id,
    j: m.NumeroJornada,
    f: fecha,
    hora: !!fecha && !fecha.endsWith('T00:00'),
    l: { id: m.IdEquipoLocal || 0, n: limpio(m.EquipoLocal), e: limpio(m.URLEscudoEquipoLocal) },
    v: { id: m.IdEquipoVisitante || 0, n: limpio(m.EquipoVisitante), e: limpio(m.URLEscudoEquipoVisitante) },
    ok: jugado,
    st: estado,
  };
  if (jugado) { p.gl = gl; p.gv = gv; }
  if (sets.length) p.sets = sets;
  if (cj.Direccion || m.Campo) {
    p.campo = { n: limpio(cj.Nombre), d: limpio(cj.Direccion) || limpio(m.Campo) };
    if (cj.Latitud && cj.Longitud) { p.campo.lat = cj.Latitud; p.campo.lon = cj.Longitud; }
  }
  return p;
}

export function jornadaCorta(j) {
  if (!j || !j.Id) return null;
  return {
    id: j.Id,
    num: j.NumeroJornada,
    f: limpio(j.Fecha).slice(0, 10),
    partidos: (j.Enfrentamientos || []).map(partido).sort((a, b) => a.f.localeCompare(b.f)),
  };
}

export function clasificacion(filas) {
  return (filas || []).map((r) => {
    const f = {
      pos: r.Posicion, id: r.IdEquipo, n: limpio(r.Equipo), e: limpio(r.URLEscudo),
      pj: r.Disputados, g: r.Ganados, e2: r.Empatados, p: r.Perdidos,
      a: r.Favor, c: r.Contra, dif: r.Diferencia, pts: r.Puntos,
    };
    if (r.TantosFavorVoleibol != null) { f.ta = r.TantosFavorVoleibol; f.tc = r.TantosContraVoleibol; }
    return f;
  });
}
