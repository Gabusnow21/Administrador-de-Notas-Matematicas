#!/usr/bin/env bash
# Preflight compartido por los builds desktop. Se carga con:
#   source "$(dirname "${BASH_SOURCE[0]}")/preflight.sh"
# No ejecuta `set -e`: deja el control de errores al script que lo incluye.

# pnpm corre los scripts con `sh -c`, que no lee ~/.bashrc; si Rust está
# instalado pero ~/.cargo/bin no está en PATH, Tauri falla con
# "failed to run 'cargo metadata' ... No such file or directory".
# Lo agregamos automáticamente si cargo existe en su ubicación habitual.
if ! command -v cargo >/dev/null 2>&1 && [ -x "$HOME/.cargo/bin/cargo" ]; then
  export PATH="$HOME/.cargo/bin:$PATH"
fi

edumath_require_cmd() {
  local cmd="$1" hint="$2"
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "ERROR: '$cmd' no esta en PATH. $hint" >&2
    if [ "$cmd" = "cargo" ] || [ "$cmd" = "rustc" ]; then
      echo "       Si acabas de instalar Rust, ejecuta antes: source \"\$HOME/.cargo/env\"" >&2
      echo "       (o abre una terminal nueva para recargar ~/.bashrc)." >&2
    fi
    return 1
  fi
}

edumath_require_rust() {
  edumath_require_cmd cargo "Instala Rust: https://rustup.rs" || return 1
  edumath_require_cmd rustc "Instala Rust: https://rustup.rs" || return 1
  # Tauri 2.13 exige rustc >= 1.92; el de los repos de distro puede ser viejo.
  local ver
  ver="$(rustc --version 2>/dev/null | awk '{print $2}')"
  local mayor menor
  mayor="${ver%%.*}"
  menor="${ver#*.}"; menor="${menor%%.*}"
  if [ -n "$mayor" ] && { [ "$mayor" -lt 1 ] || { [ "$mayor" -eq 1 ] && [ "$menor" -lt 92 ]; }; }; then
    echo "ERROR: rustc $ver es muy viejo; Tauri 2.13 requiere >= 1.92. Actualiza con: rustup update stable" >&2
    return 1
  fi
}
