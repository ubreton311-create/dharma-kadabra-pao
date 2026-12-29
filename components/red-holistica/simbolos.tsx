/**
 * Símbolos de la red holística · SVG en línea, sin fuentes exóticas.
 *
 * El brief pedía runas para las intenciones (`Noto Sans Runic`). Este repo no
 * empaqueta esa fuente y sin ella los glifos caen en cuadros vacíos, así que
 * cada intención tiene un trazo propio dibujado a mano: mismo lenguaje
 * (línea fina, geometría quieta), cero dependencias y cero base64.
 *
 * Módulo neutro: se puede usar desde Server y Client Components.
 */
import type { Intencion } from "./landing-data";

type Props = { className?: string; size?: number };

const base = (size: number) => ({
  viewBox: "0 0 24 24",
  width: size,
  height: size,
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.3,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  focusable: "false" as const,
});

/** Cuatro marcas, una por intención. `aria-hidden`: el texto siempre las acompaña. */
export function GlifoIntencion({ intencion, size = 26, className }: Props & { intencion: Intencion }) {
  const p = base(size);
  if (intencion === "amor") {
    // Dos órbitas que se tocan: el encuentro.
    return (
      <svg {...p} className={className}>
        <circle cx="9" cy="12" r="5.4" />
        <circle cx="15" cy="12" r="5.4" />
      </svg>
    );
  }
  if (intencion === "tribu") {
    // Tres presencias alrededor de un mismo fuego.
    return (
      <svg {...p} className={className}>
        <circle cx="12" cy="12" r="2.2" />
        <circle cx="12" cy="4.6" r="1.5" />
        <circle cx="18.4" cy="16" r="1.5" />
        <circle cx="5.6" cy="16" r="1.5" />
        <path d="M12 7.2v2.6M13.9 13.4l2.9 1.6M10.1 13.4l-2.9 1.6" />
      </svg>
    );
  }
  if (intencion === "proposito") {
    // Semilla que ya sabe hacia dónde crece.
    return (
      <svg {...p} className={className}>
        <path d="M12 3v18" />
        <path d="M12 11c0-3.3 2.6-6 6-6 0 3.3-2.6 6-6 6z" />
        <path d="M12 16c0-2.8-2.2-5-5-5 0 2.8 2.2 5 5 5z" />
      </svg>
    );
  }
  // Respiración: tres olas que se aquietan.
  return (
    <svg {...p} className={className}>
      <path d="M3 8.5c2.4-2.4 4.6-2.4 7 0s4.6 2.4 7 0" />
      <path d="M4.5 13c2-2 4-2 6 0s4 2 6 0" />
      <path d="M7 17.2c1.5-1.5 3-1.5 4.5 0 1.5 1.5 3 1.5 4.5 0" />
    </svg>
  );
}

export function Flecha({ size = 15, className }: Props) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M4.5 12h15M13 5.5l6.5 6.5-6.5 6.5" />
    </svg>
  );
}

export function Check({ size = 16, className }: Props) {
  return (
    <svg {...base(size)} strokeWidth={1.9} className={className}>
      <path d="M5 12.5l4.5 4.5L19 7" />
    </svg>
  );
}

export function Mas({ size = 19, className }: Props) {
  return (
    <svg {...base(size)} strokeWidth={1.5} className={className}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function Ubicacion({ size = 16, className }: Props) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1 1 13 0c0 5.4-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.4" />
    </svg>
  );
}

export function Lupa({ size = 16, className }: Props) {
  return (
    <svg {...base(size)} className={className}>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="M15.2 15.2 20 20" />
    </svg>
  );
}

export function ChevronIzq({ size = 18, className }: Props) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M14.5 4.5 8 12l6.5 7.5" />
    </svg>
  );
}

export function ChevronDer({ size = 18, className }: Props) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M9.5 4.5 16 12l-6.5 7.5" />
    </svg>
  );
}

/** Rueda de la portada: geometría quieta, decorativa. */
export function Rueda() {
  return (
    <svg viewBox="-200 -200 400 400" fill="none" stroke="currentColor" aria-hidden="true" focusable="false">
      <circle r="192" strokeWidth="0.5" />
      <circle r="148" strokeWidth="0.5" />
      <circle r="104" strokeWidth="0.5" strokeDasharray="2 7" />
      <circle r="58" strokeWidth="0.5" />
      <circle r="4.5" strokeWidth="0.5" />
      <path d="M-192 0h384M0-192v384" strokeWidth="0.3" />
      <path d="M-136-136 136 136M136-136-136 136" strokeWidth="0.3" />
      <path d="M-58-186h116M-186 58h372M-58 186h116M-186-58h372" strokeWidth="0.25" opacity="0.5" />
    </svg>
  );
}

/** Constelación de ciudades del hero: puntos unidos por una ruta punteada. */
export function Constelacion() {
  const nodos: [number, number][] = [
    [18, 30],
    [34, 18],
    [47, 34],
    [62, 23],
    [74, 40],
    [58, 55],
    [40, 62],
    [24, 52],
    [82, 66],
    [50, 80],
  ];
  const ruta = [0, 1, 3, 4, 8, 5, 9, 6, 7, 2, 0];
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="rh-const-svg" aria-hidden="true" focusable="false">
      <polyline
        points={ruta.map((i) => nodos[i].join(",")).join(" ")}
        fill="none"
        stroke="currentColor"
        strokeWidth="0.22"
        strokeDasharray="1 1.8"
      />
      {nodos.map(([x, y], i) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={i % 4 === 0 ? 1.05 : 0.55} fill="currentColor" stroke="none" />
      ))}
    </svg>
  );
}
