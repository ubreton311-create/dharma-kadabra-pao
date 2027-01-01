"use client";

/**
 * «Sugerencias para ti» · PR 7C.
 *
 * Panel lateral de /mi-cuenta/cozy con hasta tres tarjetas REALES de la red,
 * cada una con su «Por qué te lo sugiero». Si no hay coincidencia, lo dice con
 * el texto honesto y ofrece la lista de espera. Nunca muestra semillas aquí:
 * una sugerencia personal no puede ser un ejemplo.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import type { CozyReason } from "@/lib/cozy/razones";
import type { TarjetaEmparejada } from "@/lib/cozy/emparejamiento";
import { PorQueSugiero } from "./cozy-transparencia";

interface RespuestaSugerencias {
  tarjetas: TarjetaEmparejada[];
  sinCoincidencia: boolean;
  mensaje: string;
  personalizado: boolean;
}

const ETIQUETA_TIPO: Record<TarjetaEmparejada["tipo"], string> = {
  experiencia: "Experiencia",
  casa: "Casa",
  circulo: "Círculo",
  curso: "Curso gratuito",
  profesional: "Profesional",
};

const claseCta =
  "mt-3 inline-flex min-h-[44px] items-center rounded-full border border-dk-oro bg-dk-oro px-4 text-[11px] font-semibold uppercase tracking-[.14em] text-dk-cafe hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dk-oro";

export function PanelSugerencias() {
  const [datos, setDatos] = useState<RespuestaSugerencias | null>(null);
  const [estado, setEstado] = useState<"cargando" | "listo" | "error">("cargando");

  useEffect(() => {
    let vivo = true;
    fetch("/api/cozy/recomendaciones", { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as RespuestaSugerencias | null;
        if (!vivo) return;
        if (res.ok && json) {
          setDatos(json);
          setEstado("listo");
        } else {
          setEstado("error");
        }
      })
      .catch(() => vivo && setEstado("error"));
    return () => {
      vivo = false;
    };
  }, []);

  return (
    <section
      aria-labelledby="cozy-sugerencias"
      className="rounded-[24px] border border-dk-oro/45 bg-white/65 px-5 py-5"
    >
      <h2 id="cozy-sugerencias" className="font-serif text-[20px] text-dk-cafe">
        Sugerencias para ti
      </h2>
      <p className="mt-1 text-[12px] leading-relaxed text-dk-humo">
        Solo propuestas reales de la red. Usamos tu memoria consentida o tu perfil visible; si no los activas, no
        personalizamos nada.
      </p>

      {estado === "cargando" ? (
        <p className="mt-4 text-[13px] text-dk-humo" role="status">
          Buscando coincidencias reales…
        </p>
      ) : null}

      {estado === "error" ? (
        <p className="mt-4 text-[13px] text-dk-humo" role="status">
          No pudimos leer las sugerencias ahora. Puedes intentarlo más tarde.
        </p>
      ) : null}

      {estado === "listo" && datos ? (
        <div className="mt-4 grid gap-4">
          {datos.tarjetas.length === 0 ? (
            <div className="rounded-[16px] border border-dk-linea bg-dk-crema/70 px-4 py-4">
              <p className="text-[13.5px] leading-relaxed text-dk-cafe">{datos.mensaje}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href="/red-holistica#profesionales" className={claseCta}>
                  Proponer una casa
                </Link>
                <Link href="/red-holistica#lista" className={claseCta.replace("bg-dk-oro", "bg-transparent")}>
                  Anotarme en la lista
                </Link>
              </div>
            </div>
          ) : (
            datos.tarjetas.map((t) => (
              <article
                key={`${t.tipo}-${t.titulo}`}
                className="rounded-[16px] border border-dk-linea bg-white/80 px-4 py-4"
              >
                <p className="text-[10px] font-semibold uppercase tracking-[.18em] text-dk-oro-tinta">
                  {ETIQUETA_TIPO[t.tipo]}
                  {t.ciudad ? ` · ${t.ciudad}` : ""}
                </p>
                <h3 className="mt-1 font-serif text-[17px] leading-snug text-dk-cafe">{t.titulo}</h3>
                <p className="mt-1 text-[12.5px] leading-relaxed text-dk-humo">{t.detalle}</p>
                {t.externo ? (
                  <a href={t.destino} target="_blank" rel="noreferrer noopener" className={claseCta}>
                    {t.cta}
                  </a>
                ) : (
                  <Link href={t.destino} className={claseCta}>
                    {t.cta}
                  </Link>
                )}
                <PorQueSugiero razones={t.razones as CozyReason[]} />
              </article>
            ))
          )}

          {datos.tarjetas.length > 0 && datos.mensaje ? (
            <p className="text-[12px] text-dk-humo">{datos.mensaje}</p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
