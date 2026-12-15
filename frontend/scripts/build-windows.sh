#!/usr/bin/env bash
set -euo pipefail

# Build Windows: instalador NSIS (.exe).
# - En Windows nativo usa el target MSVC (x86_64-pc-windows-msvc).
# - Desde Linux usa el target GNU (x86_64-pc-windows-gnu) como cross-compile
#   experimental: requiere rustup, mingw-w64 y NSIS (makensis).

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=preflight.sh
source "$SCRIPT_DIR/preflight.sh"

fail() {
  echo "ERROR: $*" >&2
  exit 1
}

command -v pnpm >/dev/null 2>&1 || fail "pnpm no esta instalado."
edumath_require_rust || fail "Rust no cumple los requisitos (ver arriba). Diagnostico: pnpm tauri:doctor"

OS_NAME="$(uname -s)"
case "$OS_NAME" in
  MINGW*|MSYS*|CYGWIN*)
    TARGET="${TAURI_TARGET:-x86_64-pc-windows-msvc}"
    ;;
  *)
    TARGET="${TAURI_TARGET:-x86_64-pc-windows-gnu}"
    command -v x86_64-w64-mingw32-gcc >/dev/null 2>&1 \
      || fail "Falta el enlazador GNU para Windows. En Debian/Ubuntu: sudo apt install gcc-mingw-w64-x86-64 nsis"
    command -v makensis >/dev/null 2>&1 \
      || fail "Falta NSIS (makensis) para empaquetar el instalador. En Debian/Ubuntu: sudo apt install nsis"
    ;;
esac

if command -v rustup >/dev/null 2>&1; then
  rustup target add "$TARGET"
fi

echo "=== EduMath Desktop (Windows, $TARGET) ==="
echo "El comando beforeBuildCommand compila Angular (configuracion desktop)."

pnpm tauri build --target "$TARGET" --bundles nsis

echo "=== Build completo ==="
echo "Instalador: src-tauri/target/$TARGET/release/bundle/nsis/"
