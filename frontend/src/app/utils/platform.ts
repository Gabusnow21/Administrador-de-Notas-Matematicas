/**
 * Detección del entorno Tauri. En Tauri 2 el global `__TAURI__` solo existe
 * si `app.withGlobalTauri` está activo; también se comprueba el interno.
 */
export function isTauriSync(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('__TAURI__' in window || '__TAURI_INTERNALS__' in window)
  );
}

export async function isTauri(): Promise<boolean> {
  return isTauriSync();
}
