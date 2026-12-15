#!/bin/bash
# Instala en el Mac el robot que descarga los resultados de ECM cada 20 minutos.
# Uso (en Terminal):
#   curl -fsSL https://raw.githubusercontent.com/CacharronGuillermo/juegos-ecm/main/robot/instalar.sh | bash
set -euo pipefail

REPO="${REPO:-CacharronGuillermo/juegos-ecm}"
DIR="$HOME/JuegosECM"
NODEV="v22.12.0"
PLIST="$HOME/Library/LaunchAgents/org.juegosecm.robot.plist"

echo ""
echo "▶ Instalando el robot de Juegos ECM en $DIR"
mkdir -p "$DIR/app" "$DIR/data"

# 1. Node propio (no toca nada del sistema)
if [ ! -x "$DIR/node/bin/node" ]; then
  case "$(uname -m)" in arm64) A=arm64 ;; *) A=x64 ;; esac
  echo "  · Descargando Node $NODEV…"
  curl -fsSL "https://nodejs.org/dist/$NODEV/node-$NODEV-darwin-$A.tar.gz" | tar xz -C "$DIR"
  rm -rf "$DIR/node"; mv "$DIR/node-$NODEV-darwin-$A" "$DIR/node"
fi
export PATH="$DIR/node/bin:$PATH"

# 2. Código del robot
echo "  · Descargando el código desde GitHub…"
TMP="$(mktemp -d)"
curl -fsSL "https://codeload.github.com/$REPO/tar.gz/refs/heads/main" | tar xz -C "$TMP" --strip-components=1
for x in scripts robot package.json package-lock.json; do rm -rf "$DIR/app/$x"; cp -R "$TMP/$x" "$DIR/app/"; done
rm -rf "$TMP"
(cd "$DIR/app" && npm ci --omit=dev --no-audit --no-fund --loglevel=error)
touch "$DIR/app/.descargado"
cp "$DIR/app/robot/ejecutar.sh" "$DIR/ejecutar.sh"; chmod +x "$DIR/ejecutar.sh"

# 3. Token de GitHub (se guarda solo en este Mac)
if [ ! -f "$DIR/config.env" ] || ! grep -q '^GITHUB_TOKEN=.\+' "$DIR/config.env"; then
  echo ""
  echo "  Pega el token de GitHub (no se verá al pegarlo) y pulsa Intro:"
  read -rs TOKEN < /dev/tty
  echo ""
  TOKEN="$(printf '%s' "$TOKEN" | tr -d '[:space:]')"
  OK="$(curl -fsS -H "Authorization: Bearer $TOKEN" "https://api.github.com/repos/$REPO" | grep -c '"push": true' || true)"
  if [ "$OK" = "0" ]; then echo "  ✗ Ese token no puede escribir en $REPO. Revísalo y vuelve a ejecutar el instalador."; exit 1; fi
  umask 077
  cat > "$DIR/config.env" <<EOF
GITHUB_TOKEN=$TOKEN
GITHUB_REPO=$REPO
# Avisos (se rellenan más adelante; ver README)
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=
SUBS_URL=
ADMIN_TOKEN=
EOF
  echo "  ✓ Token comprobado"
fi
chmod 600 "$DIR/config.env"

# 4. Que macOS lo lance cada 20 minutos
mkdir -p "$HOME/Library/LaunchAgents"
cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>org.juegosecm.robot</string>
  <key>ProgramArguments</key><array><string>/bin/bash</string><string>$DIR/ejecutar.sh</string></array>
  <key>StartInterval</key><integer>1200</integer>
  <key>RunAtLoad</key><true/>
  <key>ProcessType</key><string>Background</string>
  <key>StandardOutPath</key><string>$DIR/launchd.log</string>
  <key>StandardErrorPath</key><string>$DIR/launchd.log</string>
</dict></plist>
EOF
launchctl bootout "gui/$(id -u)" "$PLIST" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"

echo ""
echo "✓ Robot instalado. Ahora mismo hace la primera descarga completa (unos minutos)."
echo "  Para ver qué hace:   tail -f ~/JuegosECM/robot.log"
echo "  Para desinstalarlo:  launchctl bootout gui/\$(id -u) $PLIST && rm -rf ~/JuegosECM $PLIST"
echo ""
