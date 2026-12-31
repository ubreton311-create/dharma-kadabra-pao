/**
 * Rueda de las emociones · PR 7B.
 *
 * Ocho sectores. Cada emoción trae una práctica breve y una pregunta para la
 * bitácora. No hay diagnóstico: solo invitación a nombrar y observar.
 */

export interface EmocionRueda {
  id: string;
  etiqueta: string;
  /** Sentido breve que orienta la lectura de la emoción. */
  sentido: string;
  practica: string;
  preguntaBitacora: string;
}

export const EMOCIONES_RUEDA: readonly EmocionRueda[] = [
  {
    id: "calma",
    etiqueta: "Calma",
    sentido: "Un espacio de respiro que quieres sostener.",
    practica: "Tres respiraciones lentas, contando hasta cuatro al inhalar y hasta seis al exhalar.",
    preguntaBitacora: "¿Dónde en mi cuerpo siento esta calma y qué la hace posible?",
  },
  {
    id: "alegria",
    etiqueta: "Alegría",
    sentido: "Algo te encendió o te acercó a alguien.",
    practica: "Escribe tres cosas pequeñas que te dieron alegría esta semana.",
    preguntaBitacora: "¿Qué momento de hoy quisiera repetir y con quién?",
  },
  {
    id: "gratitud",
    etiqueta: "Gratitud",
    sentido: "Reconoces lo que te sostiene.",
    practica: "Di en voz alta, o escribe, una persona y una razón por la que le agradeces.",
    preguntaBitacora: "¿Quién o qué me sostuvo esta semana sin que yo lo pidiera?",
  },
  {
    id: "esperanza",
    etiqueta: "Esperanza",
    sentido: "Miras hacia adelante con algo de confianza.",
    practica: "Escribe una intención pequeña y realizable para los próximos siete días.",
    preguntaBitacora: "¿Qué pequeño paso me acercaría a lo que deseo?",
  },
  {
    id: "tristeza",
    etiqueta: "Tristeza",
    sentido: "Algo pesa y pide un lugar donde descansar.",
    practica: "Pon una mano en el pecho y respira despacio durante un minuto, sin corregir lo que sientes.",
    preguntaBitacora: "¿Qué perdí o qué extraño, y qué necesito hoy para cuidarme?",
  },
  {
    id: "miedo",
    etiqueta: "Miedo",
    sentido: "Algo parece amenazante o incierto.",
    practica: "Nombra el miedo en una frase y pregúntate qué parte sí está en tus manos.",
    preguntaBitacora: "¿Qué temo que pase y qué sí puedo hacer hoy?",
  },
  {
    id: "enojo",
    etiqueta: "Enojo",
    sentido: "Algo cruzó un límite o una necesidad quedó sin atender.",
    practica: "Exhala más largo que el inhalo durante un minuto y luego escribe qué límite se movió.",
    preguntaBitacora: "¿Qué necesidad mía quedó sin atender y cómo podría expresarla con claridad?",
  },
  {
    id: "confusion",
    etiqueta: "Confusión",
    sentido: "Hay demasiadas voces o demasiadas opciones.",
    practica: "Escribe lo que sabes con certeza hoy, en tres líneas, sin resolver nada más.",
    preguntaBitacora: "¿Qué sé con certeza hoy, aunque no lo sepa todo?",
  },
] as const;

export function emocionPorId(id: string): EmocionRueda | null {
  return EMOCIONES_RUEDA.find((e) => e.id === id) ?? null;
}
