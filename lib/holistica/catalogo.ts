/**
 * Catálogo de prácticas y necesidades · PR 6 (módulo puro, sin servidor).
 *
 * Fuente única de la Constelación de `/red-holistica`, del buscador sin
 * acentos y del endpoint público `GET /api/holistica/directorio-publico`.
 * Los primeros 13 nodos conservan el orden histórico: el lienzo visual de la
 * Constelación dibuja esos 13 puntos fijos y el resto vive en los chips.
 * Ningún nodo afirma disponibilidad: solo nombra caminos posibles; la
 * disponibilidad real sale de casas, experiencias, círculos y profesionales
 * publicados en la base.
 */

export type NodoCatalogo = {
  id: string;
  etiqueta: string;
  categoria: "practica" | "necesidad";
  /** Sinónimos para búsqueda universal sin acentos. */
  alias: string[];
};

export const CATALOGO_PRACTICAS_Y_NECESIDADES: NodoCatalogo[] = [
  { id: "reiki", etiqueta: "Reiki", categoria: "practica", alias: ["energia", "sanacion", "armonizacion"] },
  { id: "respiracion", etiqueta: "Respiración", categoria: "practica", alias: ["breathwork", "calma", "respirar"] },
  { id: "duelo", etiqueta: "Duelo", categoria: "necesidad", alias: ["perdida", "despedida", "fallecio"] },
  { id: "coaching", etiqueta: "Coaching", categoria: "practica", alias: ["proposito", "metas", "acompanamiento"] },
  { id: "meditacion", etiqueta: "Meditación", categoria: "practica", alias: ["mindfulness", "silencio", "atencion plena"] },
  { id: "runas", etiqueta: "Runas", categoria: "practica", alias: ["oraculo", "ritual", "norte"] },
  { id: "terapia-corporal", etiqueta: "Terapia corporal", categoria: "practica", alias: ["cuerpo", "somatico", "movimiento suave"] },
  { id: "escritura", etiqueta: "Escritura", categoria: "practica", alias: ["journaling", "bitacora", "palabra"] },
  { id: "burnout", etiqueta: "Burnout", categoria: "necesidad", alias: ["agotamiento", "cansancio", "exhaustion"] },
  { id: "sueno", etiqueta: "Sueño", categoria: "necesidad", alias: ["insomnio", "descanso", "dormir"] },
  { id: "ansiedad", etiqueta: "Ansiedad", categoria: "necesidad", alias: ["nervios", "calma", "preocupacion"] },
  { id: "soledad", etiqueta: "Soledad", categoria: "necesidad", alias: ["compania", "tribu", "aislamiento"] },
  { id: "cambios", etiqueta: "Mi vida está cambiando", categoria: "necesidad", alias: ["transicion", "ciclo", "nueva etapa"] },

  // PR 6 · ampliación del catálogo (prácticas).
  { id: "sonido", etiqueta: "Baños de sonido", categoria: "practica", alias: ["sonido", "cuencos", "vibracion", "sound healing"] },
  { id: "yoga", etiqueta: "Yoga", categoria: "practica", alias: ["posturas", "ashtanga", "vinyasa", "yin"] },
  { id: "cacao", etiqueta: "Cacao ceremonial", categoria: "practica", alias: ["cacao", "ceremonia", "circulo de cacao"] },
  { id: "temazcal", etiqueta: "Temazcal", categoria: "practica", alias: ["vapor", "sudacion", "inipi"] },
  { id: "movimiento", etiqueta: "Danza y movimiento", categoria: "practica", alias: ["danza", "movimiento libre", "biodanza", "cuerpo en movimiento"] },
  { id: "arteterapia", etiqueta: "Arteterapia", categoria: "practica", alias: ["arte", "pintura", "expresion"] },
  { id: "tarot", etiqueta: "Tarot consciente", categoria: "practica", alias: ["tarot", "cartas", "lectura"] },
  { id: "astrologia", etiqueta: "Astrología", categoria: "practica", alias: ["carta natal", "astros", "zodiaco"] },
  { id: "herbolaria", etiqueta: "Herbolaria", categoria: "practica", alias: ["plantas", "hierbas", "medicina natural"] },
  { id: "aromaterapia", etiqueta: "Aromaterapia", categoria: "practica", alias: ["aceites esenciales", "aromas"] },
  { id: "masaje", etiqueta: "Masaje terapéutico", categoria: "practica", alias: ["masaje", "shiatsu", "trabajo corporal"] },
  { id: "qigong", etiqueta: "Tai chi y qigong", categoria: "practica", alias: ["tai chi", "qigong", "chi kung", "movimiento lento"] },
  { id: "canto", etiqueta: "Canto y vibración", categoria: "practica", alias: ["canto", "voz", "cantos medicina"] },
  { id: "constelaciones", etiqueta: "Constelaciones familiares", categoria: "practica", alias: ["constelaciones", "familia", "ancestros"] },
  { id: "caminatas", etiqueta: "Caminatas en la naturaleza", categoria: "practica", alias: ["senderismo", "caminar", "naturaleza", "aire libre"] },
  { id: "cocina-consciente", etiqueta: "Cocina consciente", categoria: "practica", alias: ["cocina", "comer con atencion", "mesa compartida"] },
  { id: "rituales-luna", etiqueta: "Rituales de luna", categoria: "practica", alias: ["luna", "rituales", "ciclos lunares"] },
  { id: "circulos-palabra", etiqueta: "Círculos de palabra", categoria: "practica", alias: ["circulo de palabra", "escucha", "hablar y escuchar"] },

  // PR 6 · ampliación del catálogo (necesidades).
  { id: "menopausia", etiqueta: "Menopausia", categoria: "necesidad", alias: ["climaterio", "calores", "cambios hormonales", "bochornos"] },
  { id: "estres", etiqueta: "Estrés", categoria: "necesidad", alias: ["tension", "presion", "no paro"] },
  { id: "proposito-vida", etiqueta: "Encontrar mi propósito", categoria: "necesidad", alias: ["proposito", "sentido", "que quiero", "rumbo"] },
  { id: "relaciones", etiqueta: "Relaciones y pareja", categoria: "necesidad", alias: ["pareja", "vinculos", "amor", "convivencia"] },
  { id: "autoestima", etiqueta: "Autoestima", categoria: "necesidad", alias: ["amor propio", "confianza", "seguridad en mi"] },
  { id: "maternidad", etiqueta: "Maternidad", categoria: "necesidad", alias: ["mama", "madre", "crianza", "embarazo"] },
  { id: "transicion-laboral", etiqueta: "Transición laboral", categoria: "necesidad", alias: ["trabajo", "despido", "nuevo proyecto", "emprender"] },
  { id: "migracion", etiqueta: "Migración y arraigo", categoria: "necesidad", alias: ["mudanza", "nueva ciudad", "lejos de casa", "expat"] },
  { id: "cuerpo-salud", etiqueta: "Cuidar mi cuerpo", categoria: "necesidad", alias: ["salud", "enfermedad", "recuperacion", "habitos"] },
  { id: "creatividad", etiqueta: "Bloqueo creativo", categoria: "necesidad", alias: ["crear", "inspiracion", "proyecto", "expresion"] },
  { id: "limites", etiqueta: "Poner límites", categoria: "necesidad", alias: ["limites", "decir no", "cuidarme"] },
  { id: "acompanamiento", etiqueta: "Necesito acompañamiento", categoria: "necesidad", alias: ["acompanamiento", "contencion", "escucha", "no estoy sola"] },
];

/** Normaliza sin acentos ni mayúsculas (búsqueda universal del catálogo). */
export function normalizarCatalogo(valor: string): string {
  return (valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * ¿El texto coincide con un valor (práctica/necesidad/ciudad) sin acentos?
 * Coincide por igualdad o inclusión en cualquier dirección razonable:
 * «respir» encuentra «Respiración» y «respiracion profunda» también.
 */
export function coincideCatalogo(valores: readonly string[], consulta: string): boolean {
  const q = normalizarCatalogo(consulta);
  if (!q) return true;
  return valores.some((valor) => {
    const v = normalizarCatalogo(valor);
    return v.includes(q) || (q.length >= 4 && q.includes(v));
  });
}

/**
 * Busca nodos del catálogo por etiqueta o alias, sin acentos. Si la consulta
 * es un alias («insomnio»), devuelve el nodo («Sueño») para poder conectar
 * con los registros que usan la etiqueta canónica.
 */
export function buscarEnCatalogo(consulta: string, catalogo: readonly NodoCatalogo[] = CATALOGO_PRACTICAS_Y_NECESIDADES): NodoCatalogo[] {
  const q = normalizarCatalogo(consulta);
  if (!q) return [];
  return catalogo.filter(
    (nodo) =>
      normalizarCatalogo(nodo.etiqueta) === q ||
      normalizarCatalogo(nodo.etiqueta).includes(q) ||
      nodo.alias.some((alias) => normalizarCatalogo(alias) === q || normalizarCatalogo(alias).includes(q)),
  );
}

/**
 * ¿Algún valor coincide con la consulta o con un nodo del catálogo buscado?
 * Es la regla que usan la Constelación y el directorio público: primero la
 * coincidencia directa sin acentos y después la vía alias → etiqueta.
 */
export function coincideConConsulta(valores: readonly string[], consulta: string): boolean {
  if (coincideCatalogo(valores, consulta)) return true;
  const nodos = buscarEnCatalogo(consulta);
  if (nodos.length === 0) return false;
  const claves = nodos.flatMap((nodo) => [nodo.etiqueta, ...nodo.alias]);
  return coincideCatalogo(valores, claves.join(" "));
}
