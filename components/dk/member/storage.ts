/**
 * Almacenamiento local del espacio de miembro · Dharma Kadabra 2027
 *
 * La Academia y la Bitácora de esta fase guardan su avance **en el
 * dispositivo** (`localStorage`). Este módulo concentra el acceso para que
 * ningún componente lo haga por su cuenta:
 *
 * - Todo lo que entra se sanea con `sanitize` (ver `lib/member/*`): el
 *   contenido puede venir de otra versión o manipulado.
 * - `localStorage` puede no existir (SSR) o fallar (modo privado, cuota llena):
 *   todas las lecturas y escrituras están dentro de `try`.
 * - Nada se guarda en cookies ni viaja al servidor. No hay datos personales
 *   sensibles en estas claves.
 */

"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export function readStoredJson(key: string): unknown {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function writeStoredJson(key: string, value: unknown): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeStored(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* sin almacenamiento: no hay nada que borrar */
  }
}

/**
 * Estado ligado a `localStorage`.
 *
 * `ready` distingue «todavía no he leído el dispositivo» de «ya leí y estaba
 * vacío»: sin esa distinción el primer render mostraría un estado vacío falso
 * que después salta al contenido real.
 */
export function useStoredJson<T>(
  key: string,
  sanitize: (raw: unknown) => T,
  fallback: T,
): { value: T; ready: boolean; save: (next: T) => void; clear: () => void } {
  const [value, setValue] = useState<T>(fallback);
  const [ready, setReady] = useState(false);
  const sanitizeRef = useRef(sanitize);
  const fallbackRef = useRef(fallback);
  sanitizeRef.current = sanitize;
  fallbackRef.current = fallback;

  useEffect(() => {
    let cancelled = false;
    const raw = readStoredJson(key);
    if (!cancelled) setValue(raw === null ? fallbackRef.current : sanitizeRef.current(raw));
    setReady(true);
    return () => {
      cancelled = true;
    };
  }, [key]);

  const save = useCallback(
    (next: T) => {
      setValue(next);
      writeStoredJson(key, next);
    },
    [key],
  );

  const clear = useCallback(() => {
    setValue(fallbackRef.current);
    removeStored(key);
  }, [key]);

  return { value, ready, save, clear };
}
