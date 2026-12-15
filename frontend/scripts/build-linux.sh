#!/usr/bin/env bash
set -euo pipefail

# Build Linux: AppImage + .deb (targets definidos en tauri.linux.conf.json).
# Requisitos: Rust (rustup), WebKitGTK 4.1 y GTK 3. Ver `pnpm tauri info`.

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=preflight.sh
source "$SCRIPT_DIR/preflight.sh"

TARGET="${TAURI_TARGET:-x86_64-unknown-linux-gnu}"

fail() {
  echo "ERROR: $*" >&2
  exit 1
}

command -v pnpm >/dev/null 2>&1 || fail "pnpm no esta instalado."
edumath_require_rust || fail "Rust no cumple los requisitos (ver arriba). Diagnostico: pnpm tauri:doctor"

if command -v pkg-config >/dev/null 2>&1; then
  pkg-config --exists webkit2gtk-4.1 || fail "Falta webkit2gtk-4.1. En Debian/Ubuntu: sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev"
  pkg-config --exists gtk+-3.0 || fail "Falta GTK 3. En Debian/Ubuntu: sudo apt install libgtk-3-dev"
else
  echo "WARN: pkg-config no encontrado; no se verificaron WebKitGTK/GTK." >&2
fi

if command -v rustup >/dev/null 2>&1; then
  rustup target add "$TARGET"
fi

echo "=== EduMath Desktop (Linux, $TARGET) ==="
echo "El comando beforeBuildCommand compila Angular (configuracion desktop)."

pnpm tauri build --target "$TARGET"

echo "=== Build completo ==="
echo "Artefactos: src-tauri/target/$TARGET/release/bundle/"
