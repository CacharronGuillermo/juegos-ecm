#!/bin/bash
# Una pasada del robot: descarga datos de ECM, envía avisos y sube los cambios a GitHub.
# Lo lanza macOS cada 20 minutos (launchd). Se puede ejecutar a mano para probar.
set -uo pipefail
DIR="$HOME/JuegosECM"
LOG="$DIR/robot.log"
export PATH="$DIR/node/bin:/usr/bin:/bin"

# Evita dos pasadas a la vez
if ! mkdir "$DIR/.ejecutando" 2>/dev/null; then
  if [ -n "$(find "$DIR/.ejecutando" -maxdepth 0 -mmin +30 2>/dev/null)" ]; then rmdir "$DIR/.ejecutando"; mkdir "$DIR/.ejecutando"; else exit 0; fi
fi
trap 'rmdir "$DIR/.ejecutando" 2>/dev/null' EXIT

# El log no crece sin fin
if [ -f "$LOG" ] && [ "$(wc -c < "$LOG")" -gt 2000000 ]; then tail -c 500000 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"; fi
exec >>"$LOG" 2>&1
echo "=== $(date '+%d/%m %H:%M') ==="

set -a; source "$DIR/config.env"; set +a
export DATA_DIR="$DIR/data"

# Una vez al día se actualiza el propio robot desde GitHub
if [ -z "$(find "$DIR/app/.descargado" -mmin -1440 2>/dev/null)" ]; then
  TMP="$(mktemp -d)"
  if curl -fsSL "https://codeload.github.com/$GITHUB_REPO/tar.gz/refs/heads/main" | tar xz -C "$TMP" --strip-components=1; then
    VIEJO="$(cat "$DIR/app/package-lock.json" 2>/dev/null | shasum | cut -c1-12)"
    for x in scripts robot package.json package-lock.json; do rm -rf "$DIR/app/$x"; cp -R "$TMP/$x" "$DIR/app/"; done
    NUEVO="$(shasum < "$DIR/app/package-lock.json" | cut -c1-12)"
    if [ "$VIEJO" != "$NUEVO" ] || [ ! -d "$DIR/app/node_modules" ]; then (cd "$DIR/app" && npm ci --omit=dev --no-audit --no-fund --loglevel=error); fi
    touch "$DIR/app/.descargado"
  fi
  rm -rf "$TMP"
fi

cd "$DIR/app"
node scripts/update.mjs && node robot/subir.mjs
echo "Fin ($?)"
