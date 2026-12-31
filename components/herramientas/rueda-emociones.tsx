"use client";

/**
 * Rueda de las emociones · PR 7B.
 *
 * SVG radial en tinta, bronce y oro. Cada sector es un botón accesible (teclado
 * y lector de pantalla). Al elegir una emoción aparece una práctica breve y una
 * pregunta para la bitácora. Sin animaciones si el usuario pide reducir movimiento.
 */
import { useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { EMOCIONES_RUEDA, type EmocionRueda } from "@/lib/herramientas/rueda";
import { EnvioAnonimo } from "./envio-anonimo";

const CENTRO = 200;
const R_EXTERIOR = 186;
const R_INTERIOR = 64;
const R_TEXTO = 125;

function punto(angulo: number, radio: number): string {
  const rad = (angulo * Math.PI) / 180;
  return `${(CENTRO + radio * Math.cos(rad)).toFixed(2)} ${(CENTRO + radio * Math.sin(rad)).toFixed(2)}`;
}

/** Sector anular i de N, con el primero arriba. */
function sector(i: number, total: number): { d: string; medio: number } {
  const paso = 360 / total;
  const a0 = -90 - paso / 2 + i * paso;
  const a1 = a0 + paso;
  const d = [
    `M ${punto(a0, R_EXTERIOR)}`,
    `A ${R_EXTERIOR} ${R_EXTERIOR} 0 0 1 ${punto(a1, R_EXTERIOR)}`,
    `L ${punto(a1, R_INTERIOR)}`,
    `A ${R_INTERIOR} ${R_INTERIOR} 0 0 0 ${punto(a0, R_INTERIOR)}`,
    "Z",
  ].join(" ");
  return { d, medio: a0 + paso / 2 };
}

export function RuedaEmociones() {
  const [elegida, setElegida] = useState<EmocionRueda | null>(null);

  function teclas(evento: KeyboardEvent<SVGGElement>, emocion: EmocionRueda) {
    if (evento.key === "Enter" || evento.key === " ") {
      evento.preventDefault();
      setElegida(emocion);
    }
  }

  return (
    <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-center">
      <div className="mx-auto w-full max-w-[420px]">
        <svg
          viewBox="0 0 400 400"
          role="group"
          aria-labelledby="rueda-titulo"
          className="h-auto w-full"
        >
          <title id="rueda-titulo">Rueda de las emociones: elige la que más se acerque a lo que sientes</title>
          {EMOCIONES_RUEDA.map((emocion, i) => {
            const { d, medio } = sector(i, EMOCIONES_RUEDA.length);
            const activa = elegida?.id === emocion.id;
            const [tx, ty] = punto(medio, R_TEXTO).split(" ");
            return (
              <g
                key={emocion.id}
                role="button"
                tabIndex={0}
                aria-pressed={activa}
                aria-label={emocion.etiqueta}
                onClick={() => setElegida(emocion)}
                onKeyDown={(e) => teclas(e, emocion)}
                className="cursor-pointer outline-none focus-visible:[&>path]:stroke-[#2B211C] focus-visible:[&>path]:stroke-[3px]"
              >
                <path
                  d={d}
                  fill={activa ? "#C49A5A" : "#F8F4EE"}
                  stroke="#7A5A28"
                  strokeWidth={1.5}
                  className="transition-colors duration-200 motion-reduce:transition-none hover:fill-[#EFE7DA]"
                />
                <text
                  x={tx}
                  y={ty}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="#2B211C"
                  fontFamily="var(--font-serif), Georgia, serif"
                  fontSize={17}
                  pointerEvents="none"
                >
                  {emocion.etiqueta}
                </text>
              </g>
            );
          })}
          <circle cx={CENTRO} cy={CENTRO} r={R_INTERIOR - 4} fill="#2B211C" />
          <text x={CENTRO} y={CENTRO} textAnchor="middle" dominantBaseline="middle" fill="#F8F4EE" fontSize={13} letterSpacing="2">
            ¿CÓMO TE SIENTES?
          </text>
        </svg>
      </div>

      <div aria-live="polite" className="min-h-[220px] rounded-[24px] border border-dk-linea bg-white/60 px-6 py-6">
        {elegida ? (
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-dk-oro-tinta">{elegida.etiqueta}</p>
            <h2 className="mt-2 font-serif text-[24px] leading-tight text-dk-cafe">{elegida.sentido}</h2>
            <p className="mt-4 text-[14px] leading-relaxed text-dk-cafe">
              <strong className="font-semibold">Práctica breve:</strong> {elegida.practica}
            </p>
            <p className="mt-3 text-[14px] leading-relaxed text-dk-cafe">
              <strong className="font-semibold">Para tu bitácora:</strong> {elegida.preguntaBitacora}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/mi-cuenta/bitacora"
                className="inline-flex min-h-[44px] items-center rounded-full border border-dk-oro bg-dk-oro px-5 text-[11px] font-semibold uppercase tracking-[.14em] text-dk-cafe hover:brightness-105"
              >
                Escribir en mi bitácora
              </Link>
              <Link
                href="/herramientas/ideas-bitacora"
                className="inline-flex min-h-[44px] items-center rounded-full border border-dk-linea px-5 text-[11px] font-semibold uppercase tracking-[.14em] text-dk-cafe hover:border-dk-oro"
              >
                Ver más ideas
              </Link>
            </div>
            <p className="mt-4 text-[12px] text-dk-humo">
              Sin cuenta puedes escribirla en papel. La bitácora de Dharma es privada y requiere tu sesión.
            </p>
            <EnvioAnonimo toolSlug="rueda-emociones" resultado={[elegida.id]} />
          </div>
        ) : (
          <p className="text-[15px] leading-relaxed text-dk-humo">
            Toca un sector o usa Tab y Enter para elegir la emoción que más se parezca a lo que sientes ahora. No hay
            respuestas correctas.
          </p>
        )}
      </div>
    </div>
  );
}
