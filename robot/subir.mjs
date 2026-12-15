// Sube a GitHub (carpeta docs/data del repositorio) los ficheros de datos que han
// cambiado, en un solo commit, usando la API de GitHub. No necesita git instalado.
//   GITHUB_TOKEN  token "fine-grained" con permiso Contents: Read and write en el repositorio
//   GITHUB_REPO   usuario/repositorio (p. ej. CacharronGuillermo/juegos-ecm)
//   DATA_DIR      carpeta local con los datos (la que rellena scripts/update.mjs)

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const { GITHUB_TOKEN, GITHUB_REPO, DATA_DIR } = process.env;
const RAMA = process.env.GITHUB_BRANCH || 'main';
const DESTINO = 'docs/data';
if (!GITHUB_TOKEN || !GITHUB_REPO || !DATA_DIR) { console.error('Faltan GITHUB_TOKEN, GITHUB_REPO o DATA_DIR'); process.exit(1); }

async function gh(metodo, ruta, cuerpo) {
  const r = await fetch(`https://api.github.com/repos/${GITHUB_REPO}${ruta}`, {
    method: metodo,
    headers: {
      Authorization: `Bearer ${GITHUB_TOKEN}`, Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'juegos-ecm-robot',
      ...(cuerpo ? { 'Content-Type': 'application/json' } : {}),
    },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const txt = await r.text();
  if (!r.ok) { const e = new Error(`GitHub ${metodo} ${ruta}: HTTP ${r.status} ${txt.slice(0, 200)}`); e.status = r.status; throw e; }
  return txt ? JSON.parse(txt) : null;
}

async function listar(dir, base = dir) {
  const out = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...await listar(p, base));
    else if (e.name.endsWith('.json')) out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out;
}

const shaBlob = (buf) => crypto.createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex');

async function subir(intento = 1) {
  const ref = await gh('GET', `/git/ref/heads/${RAMA}`);
  const commit = await gh('GET', `/git/commits/${ref.object.sha}`);
  const arbol = await gh('GET', `/git/trees/${commit.tree.sha}?recursive=1`);
  const remotos = new Map(arbol.tree.filter((t) => t.type === 'blob').map((t) => [t.path, t.sha]));

  const cambios = [];
  for (const rel of await listar(DATA_DIR)) {
    const buf = await fs.readFile(path.join(DATA_DIR, rel));
    const destino = `${DESTINO}/${rel}`;
    if (remotos.get(destino) !== shaBlob(buf)) cambios.push({ destino, buf });
  }
  if (!cambios.length) { console.log('GitHub ya está al día.'); return; }

  const entradas = [];
  for (const c of cambios) {
    const b = await gh('POST', '/git/blobs', { content: c.buf.toString('base64'), encoding: 'base64' });
    entradas.push({ path: c.destino, mode: '100644', type: 'blob', sha: b.sha });
  }
  const nuevoArbol = await gh('POST', '/git/trees', { base_tree: commit.tree.sha, tree: entradas });
  const hora = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date());
  const nuevo = await gh('POST', '/git/commits', { message: `Datos ${hora} (${cambios.length} ficheros)`, tree: nuevoArbol.sha, parents: [ref.object.sha] });
  try {
    await gh('PATCH', `/git/refs/heads/${RAMA}`, { sha: nuevo.sha });
  } catch (e) {
    if (e.status === 422 && intento < 3) return subir(intento + 1); // alguien subió algo a la vez: reintenta
    throw e;
  }
  console.log(`Subidos ${cambios.length} ficheros a GitHub.`);
}

subir().catch((e) => { console.error(e.message); process.exit(1); });
