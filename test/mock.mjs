// Servidor que imita las llamadas públicas de juegosdeportivos.ecmadrid.org.
// Grupo 163 = datos reales (Prebenjamín fútbol sala, grupo 5) a 15/12/2026.
import http from 'node:http';

const T = {
  66: ['JESÚS MARÍA "A"', '/documentos/wallimages/imagepath/Emblema_0029.jpg'],
  762: ['INMACULADA CONCEPCIÓN "B"', '/Documentos/Instituciones/83/Emblema_0083_INMAC.PNG'],
  434: ['SAGRADA FAMILIA JORGE JUAN', '/documentos/wallimages/imagepath/Emblema_0058.jpg'],
  498: ['CALASANCIO "A"', '/documentos/wallimages/imagepath/Emblema_0023.jpg'],
  940: ['NUESTRA SEÑORA DEL LORETO FESD "D"', '/documentos/wallimages/imagepath/Emblema_0079.jpg'],
  98: ['SANTA ANA Y SAN RAFAEL "B"', '/documentos/wallimages/imagepath/Emblema_0001.jpg'],
  250: ['SANTA MARÍA DEL PILAR "C"', '/documentos/wallimages/imagepath/Emblema_0051.jpg'],
  192: ['CLARET "D"', '/documentos/wallimages/imagepath/Emblema_0048.jpg'],
  // otros grupos (sintéticos a partir de nombres reales)
  499: ['CALASANCIO "B"', '/documentos/wallimages/imagepath/Emblema_0023.jpg'],
  60: ['MARIANISTAS "B"', ''], 61: ['SAN AGUSTÍN "C"', ''], 62: ['CLARET "E"', ''],
  802: ['FEC SANTA JOAQUINA DE VEDRUNA "C"', '/documentos/wallimages/imagepath/Emblema_0061.jpg'],
  145: ['SAN PATRICIO MORALEJA "C"', '/documentos/wallimages/imagepath/Emblema_0030.jpg'],
  956: ['RICHMOND PARK SCHOOL "B"', ''], 922: ['LA SALLE SAGRADO CORAZÓN "B"', ''],
  165: ['EL PRADO', '/Documentos/Instituciones/104/Emblema_0104_EL PR.JPG'],
  665: ['TRINITY COLLEGE SS REYES "B"', ''], 748: ['VIRGEN DE MIRASIERRA "A"', ''],
  700: ['ESCUELA IDEO', ''], 701: ['FEC SANTA JOAQUINA DE VEDRUNA', ''],
};
const C = {
  PV42P: ['CALLE DEL PRÍNCIPE DE VERGARA, 42', 'POLIDEPORTIVO - CUBIERTO', 40.4280821, -3.6793125],
  PV42A: ['CALLE DEL PRÍNCIPE DE VERGARA, 42', 'CAMPO AYALA - EXTERIOR', 40.4280821, -3.6793125],
  PV42R: ['CALLE DEL PRÍNCIPE DE VERGARA, 42', 'CAMPO DON RAMÓN DE LA CRUZ - EXTERIOR', 40.4280821, -3.6793125],
  CMB: ['CALLE DEL CORAZÓN DE MARÍA, 1B', 'CAMPO B - EXTERIOR', 40.4402892, -3.6723357],
  CMC: ['CALLE DEL CORAZÓN DE MARÍA, 1B', 'CAMPO C - EXTERIOR', 40.4402892, -3.6723357],
  NB87: ['CALLE DE NÚÑEZ DE BALBOA, 87', 'CAMPO FÚTBOL SALA - EXTERIOR', 40.433438, -3.682187],
  RM1: ['CALLE DE LOS REYES MAGOS, 3', 'SETOS CAMPO 1 - EXTERIOR', 40.4121082577153, -3.67430768858469],
  RM2: ['CALLE DE LOS REYES MAGOS, 3', 'SETOS CAMPO 2 - EXTERIOR', 40.4121082577153, -3.67430768858469],
  CT2: ['CALLE DE LOS CONDES DE TORREANAZ, 2', 'CAMPO FÚTBOL SALA - EXTERIOR', 40.42165, -3.668021],
  DP25: ['CALLE DEL GENERAL DÍAZ PORLIER, 25', 'CAMPO FÚTBOL SALA - EXTERIOR', 40.4268293, -3.6772436],
  JJ165: ['CALLE DE JORGE JUAN, 165', 'PATIO E.S.O. - EXTERIOR', 40.4227876838547, -3.66464770512237],
  DP562: ['CALLE DEL GENERAL DÍAZ PORLIER, 56', 'CAMPO 2 - EXTERIOR', 40.4302086, -3.6766333],
  DP56P: ['CALLE DEL GENERAL DÍAZ PORLIER, 56', 'POLIDEPORTIVO - CUBIERTO', 40.4302086, -3.6766333],
};

// [id, jornadaId, num, fechaHora, local, visitante, gl, gv, jugado, campo, sets?]
const P = [
  [9816, 2478, 1, '2026-11-13T18:00', 940, 434, 1, 3, 1, 'PV42P'],
  [9814, 2478, 1, '2026-11-25T17:30', 192, 762, 0, 10, 1, 'CMB'],
  [9815, 2478, 1, '2026-11-25T18:00', 66, 98, 10, 0, 1, 'NB87'],
  [9813, 2478, 1, '2026-12-15T18:00', 250, 498, null, null, 0, 'RM2'],
  [9817, 2479, 2, '2026-11-22T11:15', 98, 940, 7, 6, 1, 'CT2'],
  [9818, 2479, 2, '2026-11-30T18:15', 762, 66, 7, 11, 1, 'DP25'],
  [9820, 2479, 2, '2026-12-02T17:30', 434, 250, 10, 0, 1, 'JJ165'],
  [9819, 2479, 2, '2026-12-11T18:00', 498, 192, 11, 1, 1, 'DP562'],
  [9823, 2480, 3, '2026-11-27T19:15', 66, 498, 10, 0, 1, 'NB87'],
  [9822, 2480, 3, '2026-11-28T10:15', 192, 434, 4, 11, 1, 'CMB'],
  [9821, 2480, 3, '2026-11-28T11:30', 98, 762, 2, 12, 1, 'CT2'],
  [9824, 2480, 3, '2026-11-28T13:00', 940, 250, 10, 1, 1, 'PV42A'],
  [9828, 2481, 4, '2026-12-12T09:20', 250, 192, 2, 2, 1, 'RM1'],
  [9827, 2481, 4, '2026-12-12T11:15', 434, 66, 6, 11, 1, 'JJ165'],
  [9825, 2481, 4, '2026-12-12T11:30', 762, 940, 13, 5, 1, 'DP25'],
  [9826, 2481, 4, '2026-12-12T11:30', 498, 98, 11, 5, 1, 'DP562'],
  [9830, 2482, 5, '2026-12-19T10:00', 762, 498, 0, 0, 0, 'DP25'],
  [9832, 2482, 5, '2026-12-19T11:30', 940, 192, 0, 0, 0, 'PV42P'],
  [9831, 2482, 5, '2026-12-19T11:45', 66, 250, 0, 0, 0, 'NB87'],
  [9829, 2482, 5, '2026-12-19T13:30', 98, 434, 0, 0, 0, 'CT2'],
  [9833, 2483, 6, '2027-01-16T00:00', 434, 762, 0, 0, 0, 'JJ165'],
  [9834, 2483, 6, '2027-01-16T00:00', 250, 98, 0, 0, 0, 'RM1'],
  [9836, 2483, 6, '2027-01-16T00:00', 940, 498, 0, 0, 0, 'PV42R'],
  [9835, 2483, 6, '2027-01-16T09:00', 192, 66, 0, 0, 0, 'CMC'],
  [9837, 2484, 7, '2027-01-23T00:00', 98, 192, 0, 0, 0, 'CT2'],
  [9838, 2484, 7, '2027-01-23T00:00', 762, 250, 0, 0, 0, 'DP25'],
  [9839, 2484, 7, '2027-01-23T00:00', 498, 434, 0, 0, 0, 'DP56P'],
  [9840, 2484, 7, '2027-01-23T12:45', 66, 940, 0, 0, 0, 'NB87'],
  // Grupo 160 (sintético): prebenjamín grupo 2 con Calasancio "B"
  [9700, 2470, 1, '2026-11-14T10:00', 499, 60, 5, 3, 1, 'DP562'],
  [9701, 2470, 1, '2026-11-14T11:00', 61, 62, 2, 6, 1, 'CMB'],
  [9702, 2471, 2, '2026-12-19T09:00', 60, 61, 0, 0, 0, 'NB87'],
  [9703, 2471, 2, '2026-12-19T10:30', 62, 499, 0, 0, 0, 'CMC'],
  // Grupo 214 voleibol alevín (resultados reales de la jornada 4)
  [9900, 2600, 4, '2026-12-12T10:00', 802, 145, 2, 0, 1, 'PV42P', ['25 - 10', '25 - 18']],
  [9901, 2600, 4, '2026-12-12T11:00', 956, 922, 0, 2, 1, 'CMB', ['14 - 25', '15 - 25']],
  [9902, 2601, 5, '2026-12-19T10:00', 145, 956, 0, 0, 0, 'PV42P'],
  [9903, 2601, 5, '2026-12-19T11:00', 922, 802, 0, 0, 0, 'CMC'],
  // Grupo 139 baloncesto alevín (con un equipo que descansa)
  [9950, 2650, 4, '2026-12-12T10:00', 665, 748, 36, 32, 1, 'DP56P'],
  [9951, 2650, 4, '2026-12-12T00:00', 701, 0, 0, 0, 0, ''],
  [9952, 2650, 4, '2026-12-12T12:00', 700, 165, 7, 47, 1, 'JJ165'],
  [9953, 2651, 5, '2026-12-19T10:00', 165, 665, 0, 0, 0, 'JJ165'],
  [9954, 2651, 5, '2026-12-19T11:00', 748, 701, 0, 0, 0, 'NB87'],
];
const JORNADA_FECHA = { 2478: '2026-11-14', 2479: '2026-11-21', 2480: '2026-11-28', 2481: '2026-12-12', 2482: '2026-12-19', 2483: '2027-01-16', 2484: '2027-01-23',
  2470: '2026-11-14', 2471: '2026-12-19', 2600: '2026-12-12', 2601: '2026-12-19', 2650: '2026-12-12', 2651: '2026-12-19' };
const GRUPOS = {
  163: { dep: 2, jornadas: [2478, 2479, 2480, 2481, 2482, 2483, 2484], actual: 2482 },
  160: { dep: 2, jornadas: [2470, 2471], actual: 2471 },
  214: { dep: 3, jornadas: [2600, 2601], actual: 2601 },
  139: { dep: 1, jornadas: [2650, 2651], actual: 2651 },
};

export const estado = { partidos: P.map((x) => [...x]), peticiones: 0 };

function enfrentamiento(x) {
  const [id, , num, f, l, v, gl, gv, ok, campo, sets = []] = x;
  const c = C[campo];
  return {
    Id: id, NumeroJornada: num, FechaHora: f + ':00', IdEquipoLocal: l, EquipoLocal: T[l]?.[0] || '',
    IdEquipoVisitante: v, EquipoVisitante: T[v]?.[0] || '', URLEscudoEquipoLocal: T[l]?.[1] || '', URLEscudoEquipoVisitante: T[v]?.[1] || '',
    ResultadoEquipoLocal: gl, ResultadoEquipoVisitante: gv, IdEstadoPartido: ok ? 11 : 0,
    EstadoPartido: ok ? 'Disputado sin Incidencias' : 'Pendiente de Jugar',
    ResultadoParcial1: sets[0] || '', ResultadoParcial2: sets[1] || '', ResultadoParcial3: sets[2] || '', ResultadoParcial4: '', ResultadoParcial5: '',
    Campo: c ? `${c[0]} - ${c[1]}` : '', CampoJuego: c ? { Direccion: c[0], Nombre: c[1], Latitud: c[2], Longitud: c[3] } : null,
  };
}

function jornadaObj(jid) {
  if (!jid) return { Id: 0, Enfrentamientos: [] };
  const ps = estado.partidos.filter((x) => x[1] === jid);
  return { Id: jid, NumeroJornada: ps[0]?.[2] || 0, Fecha: JORNADA_FECHA[jid] + 'T00:00:00', JornadaTexto: 'Jornada', Enfrentamientos: ps.map(enfrentamiento) };
}

function clasificacion(gid) {
  const g = GRUPOS[gid];
  const t = new Map();
  const fila = (id) => t.get(id) || (t.set(id, { IdEquipo: id, Equipo: T[id][0], URLEscudo: T[id][1], Disputados: 0, Ganados: 0, Empatados: 0, Perdidos: 0, Favor: 0, Contra: 0, Puntos: 0 }), t.get(id));
  for (const x of estado.partidos.filter((p) => g.jornadas.includes(p[1]))) {
    const [, , , , l, v, gl, gv, ok] = x;
    if (!l || !v) continue;
    const a = fila(l), b = fila(v);
    if (!ok) continue;
    for (const [r, f, c] of [[a, gl, gv], [b, gv, gl]]) {
      r.Disputados++; r.Favor += f; r.Contra += c;
      if (f > c) { r.Ganados++; r.Puntos += 2; } else if (f === c) { r.Empatados++; r.Puntos += 1; } else r.Perdidos++;
    }
  }
  return [...t.values()].map((r) => ({ ...r, Diferencia: r.Favor - r.Contra }))
    .sort((a, b) => b.Puntos - a.Puntos || b.Diferencia - a.Diferencia || b.Favor - a.Favor)
    .map((r, i) => ({ ...r, Posicion: i + 1 }));
}

const PORTADA = `<html><script>$("#cmbResultadoTemporada").dxSelectBox({"dataSource":{"store":new DevExpress.data.ArrayStore({"data":[{"Id":12,"Nombre":"TEMPORADA 2026-2027","Inicio":new Date(2026, 8, 1),"PreinscripcionDesde":null,"BajasHasta":null,"Activa":true,"Competiciones":null},{"Id":10,"Nombre":"TEMPORADA 2025-2026","Inicio":new Date(2025, 8, 1),"Activa":false,"Competiciones":null}]})}});
$("#cmbResultadoDeporte").dxSelectBox({"dataSource":{"store":new DevExpress.data.ArrayStore({"data":[{"Id":1,"Nombre":"BALONCESTO","RegistroDisponible":false},{"Id":2,"Nombre":"F\\u00DATBOL SALA","RegistroDisponible":false},{"Id":3,"Nombre":"VOLEIBOL","RegistroDisponible":false}]})}});</script></html>`;

const COMPS = { 1: [{ Id: 107, Nombre: 'ALEVÍN MASCULINO' }], 2: [{ Id: 111, Nombre: 'PREBENJAMÍN MIXTO' }], 3: [{ Id: 120, Nombre: 'ALEVÍN MIXTO' }] };
const CATS = { 107: [{ Id: 212, Nombre: 'ALEVÍN MASCULINO' }], 111: [{ Id: 300, Nombre: 'PREBENJAMÍN MIXTO' }], 120: [{ Id: 403, Nombre: 'ALEVÍN MIXTO' }] };
const GRS = { 212: [{ Id: 139, Nombre: 'Grupo 1' }], 300: [{ Id: 160, Nombre: 'Grupo 2' }, { Id: 163, Nombre: 'Grupo 5' }], 403: [{ Id: 214, Nombre: 'Grupo 1' }] };
const vacio = { Id: 0, Nombre: null };

export function arrancar(port = 0) {
  const srv = http.createServer((req, res) => {
    estado.peticiones++;
    const u = new URL(req.url, 'http://x');
    const q = (k) => +u.searchParams.get(k);
    const send = (obj) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(obj)); };
    if (u.pathname === '/Resultados/ResultadosTemporada') return res.end(PORTADA);
    if (u.pathname === '/api/CompeticionesPorDeporte') return send({ data: [vacio, ...(COMPS[q('IdDeporte')] || [])] });
    if (u.pathname === '/api/CategoriasPorCompeticion') return send({ data: [vacio, ...(CATS[q('IdCompeticion')] || [])] });
    if (u.pathname === '/api/GruposPorCategoria') return send({ data: [vacio, ...(GRS[q('IdCategoria')] || [])] });
    if (u.pathname === '/Clasificaciones/ObtenerClasificacionJornadaGrupo') {
      const g = GRUPOS[q('IdGrupo')];
      if (!g) return send(JSON.stringify({ previous: null, jornada: null, next: null, clasificacionJornada: [] }));
      const jid = q('IdJornada') || g.actual;
      const i = g.jornadas.indexOf(jid);
      return send(JSON.stringify({
        previous: jornadaObj(g.jornadas[i - 1] || 0), jornada: jornadaObj(jid), next: jornadaObj(g.jornadas[i + 1] || 0),
        IdNodo: 1, clasificacionJornada: clasificacion(q('IdGrupo')),
      }));
    }
    res.statusCode = 404; res.end('no');
  });
  return new Promise((r) => srv.listen(port, () => r(srv)));
}
