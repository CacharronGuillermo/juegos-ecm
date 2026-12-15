# Juegos ECM · resultados del cole en el móvil

Web app para iPhone y Android con los resultados, horarios, campos y clasificaciones de los
**Juegos Deportivos de Escuelas Católicas de Madrid**. Funciona igual que la app de Android que circula por los grupos:

1. Se abre un enlace.
2. Se añade a la pantalla de inicio.
3. Cada familia añade a sus hijos (nombre, deporte, categoría y colegio).
4. A partir de ahí se actualiza sola, y llegan **avisos** cuando se publica un resultado o se confirma o cambia un horario.

No hay que instalar nada desde fuera de la App Store ni dar permisos especiales. Los nombres de los niños
solo se guardan en el móvil de cada familia; el servidor de avisos solo conoce los números de equipo.

## Cómo funciona

```
juegosdeportivos.ecmadrid.org  ──(cada 20 min)──▶  GitHub Actions  ──▶  docs/data/*.json  ──▶  GitHub Pages (la app)
   (datos públicos)                                  │
                                                     └─ si hay resultados nuevos ──▶ avisos (web push)
                                                                                      ▲
                                    Cloudflare Worker (guarda quién quiere avisos de qué equipo)
```

- `scripts/update.mjs` lee las mismas llamadas públicas que usa la página de Resultados de ECM
  (sin iniciar sesión): deportes › categorías › grupos › jornadas y clasificación oficial.
  Cada 20 minutos repasa la jornada anterior, la actual y la siguiente de cada grupo (≈110 peticiones),
  y una vez al día de madrugada recorre la temporada entera.
- `docs/` es la app (HTML, CSS y JS sin dependencias). `docs/data/` lo genera el robot.
- `worker/worker.js` guarda las suscripciones a avisos (Cloudflare, gratis).

Todo es gratuito: GitHub Actions es ilimitado en repositorios **públicos** y Cloudflare Workers da 100.000 peticiones diarias.

---

## Puesta en marcha (unos 30 minutos, solo una vez)

### 1. Sube el proyecto a GitHub

1. Crea una cuenta en <https://github.com> si no tienes.
2. Arriba a la derecha, **+ › New repository**. Nombre: `juegos-ecm`. Marca **Public**. Pulsa **Create repository**.
3. En la página del repositorio vacío, pulsa **uploading an existing file** y arrastra **todo el contenido** de la carpeta
   `juegos-ecm` (no la carpeta en sí). Pulsa **Commit changes**.
   > En Mac, la carpeta `.github` está oculta en el Finder. Pulsa **Cmd + Mayús + .** para verla y arrástrala también.
   > Sin ella el robot no funciona. Si prefieres, usa GitHub Desktop.

### 2. Permisos del robot y publicación

1. En el repositorio: **Settings › Actions › General**. Abajo, en *Workflow permissions*, elige **Read and write permissions** y guarda.
2. **Settings › Pages**. En *Source* elige **GitHub Actions**.

### 3. Primera descarga de datos

1. Pestaña **Actions** › *Actualizar resultados* › **Run workflow**. Escribe `full` y pulsa el botón verde.
2. Tarda 2–4 minutos. Al terminar, la app queda en:
   **`https://TU-USUARIO.github.io/juegos-ecm/`**

Ábrela en el móvil, añade a tu hijo y comprueba que salen sus partidos. Desde ahora se actualiza sola cada 20 minutos,
de 7:00 a 0:00.

> Si el paso falla con errores de conexión, puede que la web de ECM no acepte peticiones desde los servidores de GitHub.
> En ese caso escríbeme y lo movemos a otro sitio (por ejemplo, un Worker de Cloudflare que haga también la descarga).

### 4. Avisos

**4a. Claves.** Abre `https://TU-USUARIO.github.io/juegos-ecm/setup.html` en el ordenador y pulsa **Generar claves**.
Deja la pestaña abierta: vas a copiar tres valores. Se generan en tu navegador y no se envían a ningún sitio.

**4b. Cloudflare (guarda las suscripciones).**

1. Crea una cuenta gratuita en <https://dash.cloudflare.com>.
2. **Storage & Databases › KV › Create**. Nombre: `juegos-ecm-subs`.
3. **Workers & Pages › Create › Create Worker**. Nombre: `juegos-ecm-avisos`. Pulsa **Deploy**.
4. **Edit code**: borra lo que hay, pega el contenido de `worker/worker.js` y pulsa **Deploy**.
5. En el Worker, **Settings › Bindings › Add › KV namespace**. *Variable name*: `SUBS`. Elige `juegos-ecm-subs`.
6. **Settings › Variables and Secrets › Add**:
   - Tipo *Secret*, nombre `ADMIN_TOKEN`, valor: el **ADMIN_TOKEN** de setup.html.
   - Tipo *Text*, nombre `ALLOWED_ORIGIN`, valor: `https://TU-USUARIO.github.io`.
7. Copia la dirección del Worker, por ejemplo `https://juegos-ecm-avisos.TU-CUENTA.workers.dev`.
   Si la abres en el navegador debe responder `{"ok":true,...}`.

**4c. Secretos en GitHub.** En el repositorio: **Settings › Secrets and variables › Actions**.

- Pestaña *Secrets* › **New repository secret**, uno por uno:
  - `VAPID_PUBLIC_KEY` → la clave pública de setup.html
  - `VAPID_PRIVATE_KEY` → la clave privada de setup.html
  - `ADMIN_TOKEN` → el mismo ADMIN_TOKEN que pusiste en Cloudflare
  - `VAPID_SUBJECT` → `mailto:` y tu correo, por ejemplo `mailto:guillermo@ejemplo.com`
- Pestaña *Variables* › **New repository variable**:
  - `SUBS_URL` → la dirección del Worker (sin `/` al final)

**4d. Configura la app.** En GitHub abre `docs/config.js`, pulsa el lápiz y rellena:

```js
vapidPublicKey: 'la clave pública de setup.html',
subsUrl: 'https://juegos-ecm-avisos.TU-CUENTA.workers.dev',
```

Pulsa **Commit changes**. El robot vuelve a publicar la app en un par de minutos.

**4e. Prueba.** En el iPhone:

1. Abre la app en Safari.
2. Toca *Compartir › Añadir a pantalla de inicio* y ábrela **desde el icono**.
3. Ve a *Ajustes › Activar avisos* y acepta.
4. Toca *Probar un aviso*.

El primer resultado real llegará en el siguiente repaso (cada 20 minutos).

### 5. Compártela

Texto sugerido para el grupo de WhatsApp:

> Os paso una app para ver resultados, horarios y clasificaciones de los Juegos Deportivos (vale para iPhone y Android, no hay que instalar nada raro):
> https://TU-USUARIO.github.io/juegos-ecm/
> 1. Ábrela en Safari (iPhone) o Chrome (Android).
> 2. iPhone: botón Compartir › «Añadir a pantalla de inicio». Android: «Instalar».
> 3. Ábrela desde el icono y añade a tus hijos: nombre, deporte, categoría y colegio.
> 4. En Ajustes, «Activar avisos» si quieres que te avise de cada resultado.

---

## Límites que conviene saber

- **Avisos en iPhone**: necesitan iOS 16.4 o posterior y que la app esté en la pantalla de inicio.
  Desde Safari sin instalar no llegan (es una norma de Apple).
- **Retraso**: los resultados aparecen cuando ECM los publica, y la app los recoge en un máximo de unos 20–30 minutos
  (GitHub a veces retrasa las tareas programadas unos minutos).
- **Escudos**: se cargan directamente de la web de ECM. Si no cargan, la app muestra las iniciales.
- **Cambios de grupo** (segunda fase): si un equipo cambia de grupo, la app lo vuelve a encontrar sola por su número de equipo.
- Si ECM cambia su web, el robot fallará y GitHub te mandará un correo. Los datos anteriores no se borran.
- App **no oficial**. Los datos son los de la web pública de Escuelas Católicas de Madrid.

## Para quien toque el código

- Probar en local sin conexión con ECM: `npm install && npm test` (usa un servidor de pruebas con datos reales del grupo 5 de prebenjamín de fútbol sala).
- Ver la app en local: `npx serve docs` (necesita datos en `docs/data`, que genera `MODE=full node scripts/update.mjs`).
- Si cambias `app.js` o `app.css`, sube el número de `VERSION` en `docs/sw.js` para que los móviles cojan la versión nueva.
