/**
 * Primeros pasos del espacio de miembro · PR 6 (módulo puro).
 *
 * Al crear la cuenta `Customer` y entrar a `/mi-cuenta`, el hub guía el
 * recorrido real: 1) perfil holístico (opt-in), 2) Match, 3) Comunidad /
 * Salas / Círculos, 4) Casas y experiencias, 5) Cozy.
 *
 * Solo dos estados se pueden afirmar desde el servidor sin inventar:
 * `perfilHolistico` (existe `HolisticMatchProfile`) y `perfilMiembroCompleto`
 * (`MemberProfile.onboardingCompletedAt`). Los pasos de exploración no se
 * marcan como completados: se ofrecen como siguiente acción honesta.
 */

export interface PasoOnboarding {
  id: "perfil-holistico" | "match" | "comunidad" | "casas" | "cozy";
  titulo: string;
  descripcion: string;
  href: string;
  cta: string;
  completado: boolean;
}

export interface EstadoOnboarding {
  perfilHolistico: boolean;
  perfilMiembroCompleto: boolean;
}

/** ¿Debe mostrarse la guía? Se oculta solo cuando ambos perfiles existen. */
export function mostrarGuiaOnboarding(estado: EstadoOnboarding): boolean {
  return !estado.perfilHolistico || !estado.perfilMiembroCompleto;
}

export function pasosOnboarding(estado: EstadoOnboarding): PasoOnboarding[] {
  return [
    {
      id: "perfil-holistico",
      titulo: "Completa tu perfil holístico (opcional)",
      descripcion:
        "Tu ciudad e intenciones para el Match consciente. Nace privado: nadie te ve hasta que activas tu visibilidad.",
      href: "/red-holistica",
      cta: "Crear mi perfil",
      completado: estado.perfilHolistico,
    },
    {
      id: "match",
      titulo: "Explora tu Match consciente",
      descripcion:
        "El mazo por intención: amor, tribu, propósito o sanación. Solo hay conversación cuando ambas personas lo declaran.",
      href: "/red-holistica",
      cta: "Ver el mazo",
      completado: estado.perfilHolistico,
    },
    {
      id: "comunidad",
      titulo: "Entra a la comunidad, las salas y los círculos",
      descripcion:
        "El feed privado, el chat de las salas por ciudad o tema y los círculos con próxima sesión.",
      href: "/mi-cuenta/comunidad/salas",
      cta: "Ir a las salas",
      completado: estado.perfilMiembroCompleto,
    },
    {
      id: "casas",
      titulo: "Explora casas y experiencias",
      descripcion:
        "Casas holísticas y encuentros publicados cerca de ti, con ficha, prácticas y agenda real.",
      href: "/red-holistica#casas",
      cta: "Ver la red",
      completado: false,
    },
    {
      id: "cozy",
      titulo: "Prueba con Cozy: ¿qué llevas cargando a solas?",
      descripcion:
        "Elige una carga y Cozy te responde con calidez y tarjetas reales de tu ciudad. Tu memoria con Cozy nace apagada.",
      href: "/mi-cuenta/cozy",
      cta: "Conversar con Cozy",
      completado: false,
    },
  ];
}
