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

La web de Escuelas Católicas solo acepta conexiones desde España, así que la descarga la hace un pequeño
**robot en el Mac** de casa. GitHub solo guarda y publica la web.

```
juegosdeportivos.ecmadrid.org ──(cada 20 min)──▶ robot en el Mac ──▶ GitHub (docs/data) ──▶ GitHub Pages (la app)
                                                     │
                                                     └─ si hay resultados nuevos ──▶ avisos (web push)
```

- `scripts/update.mjs` lee las mismas llamadas públicas que usa la página de Resultados de ECM
  (deportes › categorías › grupos › jornadas y clasificación oficial). Cada 20 minutos repasa la jornada anterior,
  la actual y la siguiente de cada grupo, y una vez al día recorre la temporada entera.
- `robot/` lo instala en el Mac (`~/JuegosECM`), con su propio Node, y sube a GitHub solo los ficheros que cambian.
  Se actualiza solo una vez al día con el código de este repositorio.
- `.github/workflows/publicar.yml` publica `docs/` en GitHub Pages cada vez que llegan datos nuevos.
- `worker/worker.js` guarda quién quiere avisos y de qué equipo (Cloudflare, gratis).

**Importante:** solo se actualiza mientras el Mac está encendido, con sesión iniciada y con internet.
Para que no se duerma enchufado: Ajustes del Sistema › Batería › Opciones › «Evitar el reposo automático con el adaptador de corriente».

## Instalar el robot en el Mac

1. Crea un token: <https://github.com/settings/personal-access-tokens/new>
   - Nombre: `robot juegos-ecm`. Caducidad: 1 año.
   - *Repository access* › **Only select repositories** › `juegos-ecm`.
   - *Permissions* › *Repository permissions* › **Contents: Read and write**.
   - **Generate token** y cópialo.
2. Abre **Terminal** y pega:
   ```
   curl -fsSL https://raw.githubusercontent.com/CacharronGuillermo/juegos-ecm/main/robot/instalar.sh | bash
   ```
3. Cuando lo pida, pega el token y pulsa Intro.

Para ver lo que hace: `tail -f ~/JuegosECM/robot.log`.

## Avisos

1. Abre `https://cacharronguillermo.github.io/juegos-ecm/setup.html` y pulsa **Generar claves**.
2. Cloudflare (gratis): crea un KV `juegos-ecm-subs` y un Worker `juegos-ecm-avisos` con el código de `worker/worker.js`,
   enlaza el KV como `SUBS`, añade el secreto `ADMIN_TOKEN` y la variable `ALLOWED_ORIGIN = https://cacharronguillermo.github.io`.
3. Rellena en `~/JuegosECM/config.env` del Mac: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT=mailto:tu@correo`,
   `SUBS_URL` (dirección del Worker) y `ADMIN_TOKEN`.
4. En `docs/config.js` del repositorio pon `vapidPublicKey` y `subsUrl`.

## Compártela

> Os paso una app para ver resultados, horarios y clasificaciones de los Juegos Deportivos (iPhone y Android, no hay que instalar nada raro):
> https://cacharronguillermo.github.io/juegos-ecm/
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
