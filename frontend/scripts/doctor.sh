#!/usr/bin/env bash
# Diagnóstico de prerrequisitos para compilar la app desktop (Tauri).
# Uso: pnpm tauri:doctor  (no modifica nada; solo reporta)

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=preflight.sh
source "$SCRIPT_DIR/preflight.sh"

ok()  { echo "  [OK]  $*"; }
falta() { echo "  [FALTA] $*"; }

echo "=== EduMath Desktop - doctor ==="
echo "PATH cargo: $(command -v cargo 2>/dev/null || echo '(no encontrado)')"

echo "--- Rust ---"
if command -v cargo >/dev/null 2>&1; then
  ok "cargo: $(cargo --version 2>/dev/null)"
  ok "rustc: $(rustc --version 2>/dev/null)"
  if edumath_require_rust 2>/dev/null; then
    ok "rustc cumple el mínimo de Tauri 2.13 (>= 1.92)"
  else
    falta "rustc < 1.92 o ausente. Actualiza: rustup update stable"
  fi
else
  falta "cargo no está en PATH."
  [ -x "$HOME/.cargo/bin/cargo" ] \
    && echo "        Existe en ~/.cargo/bin pero no en PATH: source \"\$HOME/.cargo/env\" y reintenta." \
    || echo "        Instala Rust: curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh"
fi

echo "--- Sistema (Linux) ---"
if command -v pkg-config >/dev/null 2>&1; then
  pkg-config --exists webkit2gtk-4.1 && ok "webkit2gtk-4.1: $(pkg-config --modversion webkit2gtk-4.1)" \
    || falta "webkit2gtk-4.1. Instala: sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev librsvg2-dev"
  pkg-config --exists gtk+-3.0 && ok "gtk+-3.0: $(pkg-config --modversion gtk+-3.0)" \
    || falta "gtk+-3.0. Instala: sudo apt install libgtk-3-dev"
  pkg-config --exists librsvg-2.0 && ok "librsvg-2.0: $(pkg-config --modversion librsvg-2.0)" \
    || falta "librsvg. Instala: sudo apt install librsvg2-dev"
else
  falta "pkg-config no encontrado. Instala: sudo apt install pkg-config"
fi

echo "--- Cross-compile Windows (solo si compilas el .exe desde Linux) ---"
command -v x86_64-w64-mingw32-gcc >/dev/null 2>&1 \
  && ok "mingw: $(x86_64-w64-mingw32-gcc --version | head -1)" \
  || falta "mingw gcc. Instala: sudo apt install gcc-mingw-w64-x86-64"
command -v makensis >/dev/null 2>&1 \
  && ok "NSIS: $(makensis /VERSION 2>/dev/null || echo presente)" \
  || falta "NSIS (makensis). Instala: sudo apt install nsis"

echo "--- Node/pnpm ---"
command -v node >/dev/null 2>&1 && ok "node: $(node --version)" || falta "node"
command -v pnpm >/dev/null 2>&1 && ok "pnpm: $(pnpm --version)" || falta "pnpm"

echo "--- Tauri (frontend/) ---"
command -v cargo >/dev/null 2>&1 && pnpm -C "$SCRIPT_DIR/.." exec tauri info 2>&1 | tail -n +1 | head -20
