/**
 * Transparencia y seguridad de Cozy · PR 7A.
 *
 * `PorQueSugiero`: bloque plegable «Por qué te lo sugiero» bajo una respuesta
 * con recomendación. `PanelCrisis`: recursos de México visibles cuando se
 * detecta una señal de crisis. Ambos son estáticos y accesibles (AA, teclado).
 */
import { BRAND_EMAIL, mailtoUrl } from "../../../lib/brand";
import { RECURSOS_CRISIS_MX } from "../../../lib/cozy/crisis";

/** CTA hacia personas reales de Dharma (no sustituye a la emergencia). */
const CTA_CRISIS_URL = mailtoUrl(
  "Necesito hablar con alguien de Dharma",
  "Hola. Estoy pasando por un momento difícil y quiero hablar con una persona del equipo.",
  BRAND_EMAIL,
);
import type { CozyReason } from "../../../lib/cozy/razones";

export function PorQueSugiero({ razones }: { razones: readonly CozyReason[] }) {
  if (razones.length === 0) return null;
  return (
    <details className="mt-2 max-w-[85%] rounded-[14px] border border-dk-linea bg-dk-arena/40 px-3.5 py-2 text-[12px] text-dk-humo">
      <summary className="cursor-pointer select-none font-semibold text-dk-cafe focus-visible:outline focus-visible:outline-2 focus-visible:outline-dk-oro">
        Por qué te lo sugiero
      </summary>
      <ul className="mt-2 space-y-1.5 leading-relaxed">
        {razones.map((razon) => (
          <li key={`${razon.clave}-${razon.titulo}`}>
            <span className="font-semibold text-dk-cafe">{razon.titulo}: </span>
            {razon.detalle}
          </li>
        ))}
      </ul>
    </details>
  );
}

export function PanelCrisis() {
  return (
    <section
      role="region"
      aria-label="Recursos de apoyo en México"
      className="rounded-[20px] border border-dk-oro/60 bg-dk-crema px-5 py-4 text-dk-cafe"
    >
      <h3 className="font-serif text-[18px]">Estás acompañada, y no tienes que resolverlo sola</h3>
      <p className="mt-1.5 text-[13px] leading-relaxed text-dk-humo">
        Cozy no sustituye a una persona ni a un servicio de emergencia. Si hay peligro ahora, llama al 911.
      </p>
      <ul className="mt-3 space-y-2 text-[13px]">
        {RECURSOS_CRISIS_MX.map((recurso) => (
          <li key={recurso.nombre}>
            <a
              href={recurso.href}
              className="font-semibold text-dk-cafe underline decoration-dk-oro underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-dk-oro"
            >
              {recurso.nombre}
              {"telefono" in recurso ? `: ${recurso.telefono}` : ""}
            </a>
            <span className="text-dk-humo"> · {recurso.detalle}</span>
          </li>
        ))}
      </ul>
      <a
        href={CTA_CRISIS_URL}
        className="mt-4 inline-flex min-h-[44px] items-center rounded-full border border-dk-oro bg-dk-oro px-4 text-[11px] font-semibold uppercase tracking-[.14em] text-dk-cafe hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dk-oro"
      >
        Hablar con alguien de Dharma
      </a>
    </section>
  );
}
