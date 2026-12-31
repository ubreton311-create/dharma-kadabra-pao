/**
 * Presentación honesta de agenda y perfil · PR 4.
 *
 * Funciones puras sin dependencias de servidor: seguras para importar en
 * Server y Client Components. `directorio.ts` las reexporta para el lado
 * servidor; los componentes de `/red-holistica` importan desde aquí.
 */

const KIND_LABEL: Record<string, string> = {
  CASA: "Casa holística",
  ANFITRIONA: "Anfitriona",
  TERAPEUTA: "Terapeuta",
  COACH: "Coach",
  FACILITADOR: "Facilitador/a",
};

export function etiquetaKind(kind: string): string {
  return KIND_LABEL[kind] ?? kind;
}

/** Formato legible y honesto de la agenda (`schedule` Json administrado en el dashboard). */
export function agendaTexto(schedule: unknown): string {
  if (!Array.isArray(schedule) || schedule.length === 0) return "";
  return schedule
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .map((item) => {
      const dia = String(item.day ?? item.dia ?? "").trim();
      const hora = String(item.time ?? item.hora ?? "").trim();
      const nota = String(item.note ?? item.nota ?? "").trim();
      return [dia, hora, nota].filter(Boolean).join(" · ");
    })
    .filter(Boolean)
    .slice(0, 6)
    .join(" | ");
}
