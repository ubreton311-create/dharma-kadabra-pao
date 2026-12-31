/**
 * Envoltorio servidor del header público (spec 2027 §2/§6).
 *
 * Los flags del programa son **solo servidor** (`lib/features.ts`): un
 * componente cliente no puede leerlos. Este Server Component evalúa
 * `FEATURE_DK_HOLISTIC_LANDING` — encendido por defecto — y pasa la decisión
 * ya tomada a `SiteHeader`, para que «Red Holística» aparezca junto a Inicio
 * en TODAS las páginas que usan el header (antes solo Home pasaba la prop).
 *
 * Con el flag apagado (`"false"` explícito en el entorno) el enlace desaparece
 * de la barra y `/red-holistica` responde 404: contrato del flag intacto.
 */
import { featureEnabled } from "@/lib/features";
import { SiteHeader, type SiteHeaderProps } from "@/components/dk/site-header";

export function AutoSiteHeader(props: Omit<SiteHeaderProps, "holisticLanding"> = {}) {
  return (
    <SiteHeader
      {...props}
      holisticLanding={featureEnabled("FEATURE_DK_HOLISTIC_LANDING")}
    />
  );
}
