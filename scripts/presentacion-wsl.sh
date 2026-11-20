#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
node_version="$(tr -d '[:space:]' < .nvmrc)"
export PATH="$HOME/.local/share/entradasya/node-v$node_version/bin:$PATH"
export ENTRADASYA_LOCAL_DIR="${ENTRADASYA_LOCAL_DIR:-$HOME/.local/share/proyecto-entradas-ya-hackers}"
export PG_BIN="${PG_BIN:-$(pg_config --bindir)}"
# Chromium instalado por Snap tiene /tmp privado; los artefactos de las pruebas
# deben estar en una ruta que puedan compartir Node.js y el navegador.
export TMPDIR="$HOME/.cache/entradasya-tests"
mkdir -p "$TMPDIR"
case "${1:-start}" in
  start) npm run start:local ;;
  stop) npm run stop:local ;;
  seed) npm run seed:events ;;
  url) node --input-type=module -e 'import {readFileSync} from "node:fs"; console.log(JSON.parse(readFileSync(process.env.ENTRADASYA_LOCAL_DIR + "/stack.json", "utf8")).url)' ;;
  check) npm run typecheck && npm run verify:base ;;
  browser) CHROME_BIN="${CHROME_BIN:-/usr/bin/chromium-browser}" npm run verify:web ;;
  *) echo "Uso: $0 [start|stop|seed|url|check|browser]" >&2; exit 1 ;;
esac
