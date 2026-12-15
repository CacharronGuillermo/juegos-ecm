// Prueba de extremo a extremo: recolector + novedades + avisos (en modo prueba) + Worker.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execFileP = promisify(execFile);
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import webpush from 'web-push';
import { arrancar, estado } from './mock.mjs';
import worker from '../worker/worker.js';
import http from 'node:http';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ecm-'));
const data = process.argv[2] || path.join(dir, 'data');
const ecm = await arrancar();
const base = `http://127.0.0.1:${ecm.address().port}`;

// ---- Worker con un KV en memoria, servido por HTTP ----
const kv = new Map();
const env = {
  ADMIN_TOKEN: 'secreto-de-prueba',
  SUBS: {
    put: async (k, v) => kv.set(k, v), delete: async (k) => kv.delete(k),
    get: async (k, t) => (kv.has(k) ? (t === 'json' ? JSON.parse(kv.get(k)) : kv.get(k)) : null),
    list: async ({ prefix }) => ({ keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }),
  },
};
const wsrv = http.createServer(async (req, res) => {
  const body = await new Promise((r) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => r(b)); });
  const r = await worker.fetch(new Request('http://w' + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body }), env);
  res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(await r.text());
}).listen(0);
await new Promise((r) => wsrv.on('listening', r));
const wurl = `http://127.0.0.1:${wsrv.address().port}`;

// Suscripción falsa pero con claves válidas (como la de un iPhone).
const ecdh = (await import('node:crypto')).createECDH('prime256v1'); ecdh.generateKeys();
const sub = { endpoint: 'https://web.push.apple.com/QPrueba123', keys: { p256dh: ecdh.getPublicKey('base64url'), auth: Buffer.from('1234567890abcdef').toString('base64url') } };
const r1 = await fetch(wurl + '/subscribe', { method: 'POST', body: JSON.stringify({ subscription: sub, equipos: [498] }) });
assert.equal(r1.status, 200, 'alta de suscripción');
const mala = await fetch(wurl + '/subscribe', { method: 'POST', body: JSON.stringify({ subscription: { endpoint: 'https://evil.example.com/x', keys: sub.keys }, equipos: [1] }) });
assert.equal(mala.status, 400, 'rechaza servicios push desconocidos');
assert.equal((await fetch(wurl + '/subs')).status, 401, '/subs exige token');

const vapid = webpush.generateVAPIDKeys();
const run = async (extra = {}) => (await execFileP('node', ['scripts/update.mjs'], {
  env: { ...process.env, ECM_BASE: base, DATA_DIR: data, VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey,
    SUBS_URL: wurl, ADMIN_TOKEN: env.ADMIN_TOKEN, PUSH_DRY_RUN: '1', ...extra },
  encoding: 'utf8',
})).stdout;

// 1) Primera pasada completa: sin novedades.
let out = await run({ MODE: 'full' });
console.log(out);
const g163 = JSON.parse(fs.readFileSync(path.join(data, 'g/163.json')));
assert.equal(g163.jornadas.length, 7);
assert.equal(g163.clas.find((f) => f.id === 498).pos, 4, 'Calasancio A 4.º');
assert.equal(g163.jornadas[0].partidos.find((p) => p.id === 9813).ok, false, 'J1 Calasancio pendiente');
assert.equal(g163.jornadas[4].partidos.find((p) => p.id === 9830).ok, false, 'J5 pendiente aunque traiga 0-0');
const cat = JSON.parse(fs.readFileSync(path.join(data, 'catalog.json')));
assert.equal(cat.temporada.id, 12);
assert.deepEqual(cat.deportes.map((d) => d.n), ['BALONCESTO', 'FÚTBOL SALA', 'VOLEIBOL']);
assert.ok(/Novedades: 0|novedades: 0/.test(out));
const g139 = JSON.parse(fs.readFileSync(path.join(data, 'g/139.json')));
assert.ok(g139.jornadas[0].partidos.some((p) => !p.v.id), 'partido de descanso conservado');

// 2) Llega el resultado del aplazado de hoy y se confirma la hora de la J6 del Calasancio.
const j1 = estado.partidos.find((x) => x[0] === 9813); j1[6] = 3; j1[7] = 6; j1[8] = 1;
const hoy = new Date(); const en5 = new Date(hoy.getTime() + 5 * 864e5).toISOString().slice(0, 10);
const j6 = estado.partidos.find((x) => x[0] === 9836); j6[3] = `${en5}T12:15`;
const antes = estado.peticiones;
out = await run({ MODE: 'light' });
console.log(out);
const pet = estado.peticiones - antes;
assert.ok(pet < 15, `modo ligero hace pocas peticiones (${pet})`);
assert.match(out, /resultado SANTA MARÍA DEL PILAR "C" 3 - 6 CALASANCIO "A"/);
assert.match(out, /horario NUESTRA SEÑORA DEL LORETO FESD "D"/);
assert.match(out, /\[prueba\] aviso .*Santa María del Pilar C 3 – 6 Calasancio A/);
assert.match(out, /Avisos enviados: 2/);
const g2 = JSON.parse(fs.readFileSync(path.join(data, 'g/163.json')));
assert.equal(g2.clas.find((f) => f.id === 498).pts, 6, 'clasificación al día');
const ev = JSON.parse(fs.readFileSync(path.join(data, 'eventos.json')));
assert.equal(ev.length, 2);

// 3) Sin cambios: no hay novedades ni avisos y no se reescribe nada.
out = await run({ MODE: 'light' });
assert.match(out, /Grupos con cambios: 0, novedades: 0/);

console.log('\nTODO OK. Datos de prueba en', data);
ecm.close(); wsrv.close();
