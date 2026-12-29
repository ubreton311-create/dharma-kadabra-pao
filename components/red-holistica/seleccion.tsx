"use client";

/**
 * Selección compartida de la landing · isla cliente mínima.
 *
 * Tres datos viajan entre secciones muy separadas del árbol:
 *  - `ciudad`     lo elige la persona en el Hero y lo usan el mapa («Tu ciudad»)
 *                 y el formulario de Lista de espera (precarga).
 *  - `intencion`  lo elige el Hero; el formulario lo precarga solo si la persona
 *                 tocó el selector, para no decidir por ella.
 *  - `region`     lo eligen la franja del Hero y los filtros del mapa, así que
 *                 al pulsar «LatAm» arriba, la sección de ciudades ya llega
 *                 filtrada.
 *
 * Es un contexto de React normal y corriente: sin almacenamiento, sin cookies y
 * sin llamadas de red. Nada de esto se guarda al salir de la página.
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { ORDEN_INTENCIONES, type CiudadElegida, type Intencion, type Region } from "./landing-data";

export type FiltroRegion = Region | "todas";

type Contexto = {
  ciudad: CiudadElegida | null;
  elegirCiudad: (ciudad: CiudadElegida | null) => void;
  intencion: Intencion;
  intencionTocada: boolean;
  elegirIntencion: (intencion: Intencion) => void;
  region: FiltroRegion;
  elegirRegion: (region: FiltroRegion) => void;
};

const PorDefecto: Contexto = {
  ciudad: null,
  elegirCiudad: () => {},
  intencion: ORDEN_INTENCIONES[0],
  intencionTocada: false,
  elegirIntencion: () => {},
  region: "todas",
  elegirRegion: () => {},
};

const ContextoSeleccion = createContext<Contexto>(PorDefecto);

export function ProveedorSeleccion({ children }: { children: ReactNode }) {
  const [ciudad, setCiudad] = useState<CiudadElegida | null>(null);
  const [intencion, setIntencion] = useState<Intencion>(ORDEN_INTENCIONES[0]);
  const [intencionTocada, setIntencionTocada] = useState(false);
  const [region, setRegion] = useState<FiltroRegion>("todas");

  const elegirCiudad = useCallback((nueva: CiudadElegida | null) => setCiudad(nueva), []);
  const elegirIntencion = useCallback((nueva: Intencion) => {
    setIntencion(nueva);
    setIntencionTocada(true);
  }, []);
  const elegirRegion = useCallback((nueva: FiltroRegion) => setRegion(nueva), []);

  const valor = useMemo<Contexto>(
    () => ({ ciudad, elegirCiudad, intencion, intencionTocada, elegirIntencion, region, elegirRegion }),
    [ciudad, elegirCiudad, intencion, intencionTocada, elegirIntencion, region, elegirRegion],
  );

  return <ContextoSeleccion.Provider value={valor}>{children}</ContextoSeleccion.Provider>;
}

export function useSeleccion(): Contexto {
  return useContext(ContextoSeleccion);
}
