/**
 * Herramientas gratuitas · PR 7B (lead magnets públicos, sin registro).
 *
 * Fuente única del catálogo: slug, títulos y CTA honestos. Ninguna herramienta
 * promete resultados clínicos ni cifras; todas invitan a una práctica, a la
 * bitácora o a una persona real de la red.
 */

export const HERRAMIENTA_SLUGS = [
  "rueda-emociones",
  "quiz-intencion",
  "ideas-bitacora",
  "test-practicas",
] as const;

export type HerramientaSlug = (typeof HERRAMIENTA_SLUGS)[number];

export interface Herramienta {
  slug: HerramientaSlug;
  titulo: string;
  ceja: string;
  descripcion: string;
  /** Lo que la persona obtiene; sin promesas médicas. */
  promesa: string;
  /** Duración orientativa (no es cifra de usuarios). */
  duracion: string;
}

export const HERRAMIENTAS: readonly Herramienta[] = [
  {
    slug: "rueda-emociones",
    titulo: "Rueda de las emociones",
    ceja: "Nombrar para entender",
    descripcion:
      "Elige la emoción que más se acerca a lo que sientes ahora. La rueda te propone una práctica breve y una pregunta para tu bitácora.",
    promesa: "Una práctica breve y una pregunta para escribir.",
    duracion: "2 minutos",
  },
  {
    slug: "quiz-intencion",
    titulo: "Quiz de intención holística",
    ceja: "Por dónde empiezas",
    descripcion:
      "Cinco preguntas sobre lo que buscas ahora. Te mostramos la intención que más resuena y cómo se conecta con la Red Holística.",
    promesa: "Una intención para explorar en la red.",
    duracion: "3 minutos",
  },
  {
    slug: "ideas-bitacora",
    titulo: "Ideas para tu bitácora",
    ceja: "Escribir para verte",
    descripcion:
      "Veinte preguntas privadas para escribir con calma. Puedes usarlas en papel o guardarlas en tu bitácora de Dharma Kadabra.",
    promesa: "Veinte preguntas privadas para escribir.",
    duracion: "Sin tiempo límite",
  },
  {
    slug: "test-practicas",
    titulo: "Test de prácticas y necesidades",
    ceja: "Lo que te pesa hoy",
    descripcion:
      "Marca hasta tres necesidades del momento (agotamiento, duelo, ansiedad, sueño…). Te mostramos prácticas y caminos de la red, sin diagnóstico.",
    promesa: "Prácticas y caminos de la red, sin diagnóstico.",
    duracion: "2 minutos",
  },
] as const;

export function herramientaPorSlug(slug: string): Herramienta | null {
  return HERRAMIENTAS.find((h) => h.slug === slug) ?? null;
}

export function esSlugHerramienta(slug: string): slug is HerramientaSlug {
  return (HERRAMIENTA_SLUGS as readonly string[]).includes(slug);
}
