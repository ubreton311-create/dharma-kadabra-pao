/**
 * Datos semilla y copy del ecosistema holístico · Dharma Kadabra 2027.
 *
 * REGLA DE HONESTIDAD: todo registro de este archivo es `semilla: true` y se
 * presenta en la interfaz como «Ejemplo / Semilla» o «Por confirmar». Ninguna
 * casa, anfitriona, profesional, precio o fecha se publica como dato real hasta
 * que exista una fuente verificable en base de datos. Los precios y formatos
 * (p. ej. Casa Zen · Cena de conexión 2 tiempos $750 MXN + copa opcional
 * $150 MXN) son el **ejemplo de negocio** acordado, no una reserva abierta.
 *
 * Módulo neutro (sin React ni servidor): lo leen Componentes de Servidor,
 * islas cliente y pruebas.
 */
import { formatMxn, timeZoneLabel } from "../../lib/red-holistica/format";
import { normalizar, type Intencion, type Region } from "./landing-data";

export type TipoExperiencia = "Cena de conexión" | "Café" | "Círculo" | "Retiro" | "Taller";

export type CasaSemilla = {
  id: string;
  casa: string;
  anfitriona: string;
  ciudad: string;
  estadoRegion: string;
  pais: string;
  zona: string;
  region: Region;
  ola: 1 | 2 | 3 | 4;
  tipo: TipoExperiencia;
  titulo: string;
  descripcion: string;
  cupoMax: number;
  /** Precio en MXN del formato principal; `null` = por confirmar. */
  precioMXN: number | null;
  /** Extra opcional (p. ej. copa de vino $150 MXN). */
  extraMXN?: number;
  extraEtiqueta?: string;
  /** Patrón horario local: día 0=domingo…6=sábado, hora y minuto en `zona`. */
  horario: { dia: number; h: number; mi: number };
  intenciones: Intencion[];
  practicas: string[];
  necesidades: string[];
  /** Siempre `true` en esta fase: dato demostrativo, no evento publicado. */
  semilla: true;
};

export type ProfesionalSemilla = {
  id: string;
  nombre: string;
  rol: "Terapeuta" | "Coach" | "Facilitador/a" | "Anfitriona" | "Casa holística";
  ciudad: string;
  pais: string;
  zona: string;
  practicas: string[];
  necesidades: string[];
  descripcion: string;
  semilla: true;
};

export type NodoConstelacion = {
  id: string;
  etiqueta: string;
  categoria: "practica" | "necesidad";
  /** Sinónimos para búsqueda universal sin acentos. */
  alias: string[];
};

export type CargaCozy = {
  id: string;
  etiqueta: string;
  respuesta: string;
  sugerencia: {
    tipo: "casa" | "circulo" | "experiencia";
    titulo: string;
    destino: string;
    detalle: string;
  };
};

export const copyEcosistema = {
  casas: {
    ceja: "Casas y experiencias presenciales",
    h2: "Se cumple en una mesa, no en un feed",
    sub: "Casas holísticas, anfitrionas y encuentros pequeños en cada ciudad. Los formatos de abajo son ejemplos semilla: cuando abra tu ciudad, las fechas y el cupo real se publicarán aquí.",
    semilla: "Ejemplo / Semilla",
    porConfirmar: "Fecha por confirmar",
    horarioEjemplo: "Patrón de horario de ejemplo",
    filtros: { region: "Filtrar por región", tipo: "Filtrar por tipo", todas: "Todas", todos: "Todos" },
    campos: {
      cupo: "Cupo máximo",
      precio: "Aportación",
      extra: "Opcional",
      horario: "Horario local de ejemplo",
      intencion: "Intención",
    },
    cta: "Quiero asistir / Apartar lugar",
    sinResultados: "Todavía no hay una experiencia semilla con esos filtros. Puedes proponer una casa en tu ciudad.",
    notaPrecios: "Los precios mostrados son ejemplos de formato; no se realiza ningún cobro ni reserva con pago en esta fase.",
    real: "Experiencia publicada",
    realNota: "Fechas, cupos y precios leídos de la base de datos. La reserva es manual: sin cargo ni pago en esta fase.",
    cupoRestante: "Lugares disponibles",
    fechaLocal: "Fecha y hora local",
    fechaPorConfirmar: "Fecha por confirmar",
    formulario: {
      titulo: "Solicitud de lugar · sin cobro",
      intro: "Registramos tu interés de forma manual. No hay cargo, no pedimos tarjeta y te confirmaremos cuando la casa publique fecha real.",
      nombre: "Nombre",
      correo: "Correo",
      comentario: "¿Algo que debamos saber? (opcional)",
      consentimiento: "Acepto que me contacten sobre esta solicitud conforme al aviso de privacidad.",
      enviar: "Enviar solicitud",
      enviando: "Enviando…",
      ok: "Recibimos tu solicitud de interés. Es una intención manual, no una reserva confirmada ni un cargo.",
      okTemporal: "Recibimos tu solicitud en esta vista previa (almacenamiento temporal). No es una reserva confirmada ni un cargo.",
      okDuplicado: "Ya registramos tu interés con este correo. Te avisaremos cuando haya fecha confirmada.",
      err: "No pudimos guardar tu solicitud ahora. Inténtalo en unos minutos.",
      cerrar: "Cerrar",
      lugares: "Lugares que quieres apartar",
      copa: "Quiero la copa opcional",
      telefono: "Teléfono (opcional)",
      enviarReserva: "Apartar lugar (sin cobro)",
      okReserva: "Reserva manual recibida. Sin cargo ni pago: te confirmaremos por correo.",
      folio: "Folio",
      lugaresLibres: "Lugares libres ahora",
      importe: "Importe informativo (sin cobro)",
    },
  },
  cargas: {
    ceja: "¿Qué llevas cargando a solas?",
    h2: "No tienes que sostenerlo todo sin compañía",
    sub: "Elige lo que resuena ahora. Cozy te responderá con calidez y te sugerirá un círculo, una experiencia o una casa holística según tu ciudad (ejemplos semilla).",
    nota: "Cozy no diagnostica ni sustituye acompañamiento profesional.",
    sugerenciaT: "Un paso posible",
    verCasa: "Ver experiencias y casas",
    verCirculos: "Ver círculos",
  },
  constelacion: {
    ceja: "Constelación de prácticas y necesidades",
    h2: "Lo que buscas también es un camino",
    sub: "Explora prácticas y necesidades, filtra por ciudad y descubre qué casa, círculo o profesional podría acompañarte. Inspirado en redes de cuidado, en tinta, oro y bronce.",
    buscar: "Busca una práctica o necesidad",
    filtrarCiudad: "Filtrar por ciudad",
    todas: "Todas las ciudades",
    practicas: "Prácticas",
    necesidades: "Necesidades",
    resultados: "Conexiones sugeridas",
    sinResultados: "No encontramos una coincidencia semilla todavía. Puedes sumar tu ciudad o proponer una casa.",
    tipoCasa: "Casa / Experiencia",
    tipoCirculo: "Círculo",
    tipoProfesional: "Profesional / Casa",
    leyenda: "Cada punto une una necesidad con una práctica y un lugar. Ejemplos semilla, sin cifras inventadas.",
  },
  unirse: {
    ceja: "Ecosistema local",
    h2: "Únete como Casa Holística o Profesional",
    sub: "Buscamos anfitrionas, casas, terapeutas, coaches y facilitadores en cualquier ciudad: Rosarito, Mérida, Santiago, Viña del Mar y las que vengan. Sin costo de alta en esta fase.",
    semillaT: "Nodos semilla de ejemplo",
    formTit: "Propón tu casa o tu oficio",
    tipo: "¿Qué quieres sumar?",
    tipos: ["Casa holística", "Anfitriona", "Terapeuta", "Coach", "Facilitador/a"] as const,
    nombre: "Nombre o nombre de la casa",
    correo: "Correo de contacto",
    ciudad: "Ciudad",
    estado: "Estado o región",
    pais: "País",
    zona: "Zona horaria",
    descripcion: "Cuéntanos qué sostienes (máx. 400 caracteres)",
    consentimiento: "Acepto que nos contacten para evaluar mi solicitud conforme al aviso de privacidad.",
    cta: "Enviar solicitud",
    enviando: "Enviando…",
    ok: "Recibimos tu propuesta. La revisaremos y te escribiremos cuando haya un nodo en tu ciudad.",
    okTemporal: "Recibimos tu propuesta en esta vista previa (almacenamiento temporal). Te escribiremos al conectar la base.",
    okDuplicado: "Ya recibimos una propuesta con este correo. Te avisaremos cuando sigamos el proceso.",
    err: "No pudimos guardar tu propuesta ahora. Inténtalo en unos minutos.",
    precarga: "Ciudad precargada:",
    nota: "No publicamos perfiles ni cobros sin tu consentimiento explícito.",
  },
  nodos: {
    titulo: "Tres formas de entrar a una ciudad",
    casa: "Casa / Anfitriona",
    casaD: "Una anfitriona local abre su espacio y sostiene encuentros pequeños.",
    evento: "Evento puntual",
    eventoD: "Una cena, café o círculo de visita activa el nodo temporalmente.",
    espera: "Lista de espera",
    esperaD: "Personas registradas por orden hasta reunir el umbral real.",
  },
};

/** Casas y formatos SEMILLA (ejemplos de negocio; ninguno es un evento confirmado). */
export const casasSemilla: CasaSemilla[] = [
  {
    id: "casa-zen-rosarito",
    casa: "Casa Zen",
    anfitriona: "Elena",
    ciudad: "Rosarito",
    estadoRegion: "Baja California",
    pais: "México",
    zona: "America/Tijuana",
    region: "mexico",
    ola: 1,
    tipo: "Cena de conexión",
    titulo: "Cena de conexión · 2 tiempos",
    descripcion:
      "Mesa pequeña para conversar sin prisa, con intención declarada y guía amable de la anfitriona. Formato semilla de Casa Zen.",
    cupoMax: 8,
    precioMXN: 750,
    extraMXN: 150,
    extraEtiqueta: "Copa de vino opcional",
    horario: { dia: 6, h: 19, mi: 30 },
    intenciones: ["amor", "tribu"],
    practicas: ["Meditación", "Respiración", "Escritura"],
    necesidades: ["Soledad", "Cambios de vida", "Sueño"],
    semilla: true,
  },
  {
    id: "casa-agua-merida",
    casa: "Casa del Agua",
    anfitriona: "Mariana",
    ciudad: "Mérida",
    estadoRegion: "Yucatán",
    pais: "México",
    zona: "America/Merida",
    region: "mexico",
    ola: 1,
    tipo: "Círculo",
    titulo: "Círculo de respiración al atardecer",
    descripcion: "Respiración guiada y sobremesa breve en un patio tranquilo. Cupo reducido para poder escucharnos.",
    cupoMax: 8,
    precioMXN: null,
    horario: { dia: 0, h: 17, mi: 0 },
    intenciones: ["sanacion", "tribu"],
    practicas: ["Respiración", "Meditación", "Runas"],
    necesidades: ["Ansiedad", "Burnout", "Sueño"],
    semilla: true,
  },
  {
    id: "casa-cordillera-santiago",
    casa: "Casa Cordillera",
    anfitriona: "Clara",
    ciudad: "Santiago",
    estadoRegion: "Región Metropolitana",
    pais: "Chile",
    zona: "America/Santiago",
    region: "latam",
    ola: 2,
    tipo: "Taller",
    titulo: "Taller de duelo y escritura",
    descripcion: "Un espacio contenido para nombrar lo que se fue, acompañadas por una facilitadora y en grupo pequeño.",
    cupoMax: 10,
    precioMXN: null,
    horario: { dia: 3, h: 18, mi: 30 },
    intenciones: ["sanacion", "tribu"],
    practicas: ["Escritura", "Reiki", "Terapia corporal"],
    necesidades: ["Duelo", "Soledad", "Cambios de vida"],
    semilla: true,
  },
  {
    id: "casa-luz-cdmx",
    casa: "Casa Luz",
    anfitriona: "Inés",
    ciudad: "CDMX",
    estadoRegion: "Ciudad de México",
    pais: "México",
    zona: "America/Mexico_City",
    region: "mexico",
    ola: 1,
    tipo: "Café",
    titulo: "Café de propósito y colaboración",
    descripcion: "Conversación por intención para personas que quieren crear algo con sentido en comunidad.",
    cupoMax: 6,
    precioMXN: null,
    horario: { dia: 2, h: 10, mi: 0 },
    intenciones: ["proposito", "tribu"],
    practicas: ["Coaching", "Journaling", "Meditación"],
    necesidades: ["Burnout", "Cambios de vida"],
    semilla: true,
  },
  {
    id: "casa-mar-lisboa",
    casa: "Casa Mar",
    anfitriona: "Sofía",
    ciudad: "Lisboa",
    estadoRegion: "Lisboa",
    pais: "Portugal",
    zona: "Europe/Lisbon",
    region: "europa",
    ola: 4,
    tipo: "Retiro",
    titulo: "Retiro breve de pausa y cuerpo",
    descripcion: "Un fin de semana cuidado para bajar el ritmo: movimiento suave, silencio y mesa compartida.",
    cupoMax: 10,
    precioMXN: null,
    horario: { dia: 5, h: 11, mi: 0 },
    intenciones: ["sanacion", "amor"],
    practicas: ["Terapia corporal", "Respiración", "Meditación"],
    necesidades: ["Burnout", "Sueño", "Ansiedad"],
    semilla: true,
  },
];

/** Profesionales y casas SEMILLA, vinculables desde la Constelación. */
export const profesionalesSemilla: ProfesionalSemilla[] = [
  {
    id: "pro-elena-rosarito",
    nombre: "Casa Zen · Elena",
    rol: "Anfitriona",
    ciudad: "Rosarito",
    pais: "México",
    zona: "America/Tijuana",
    practicas: ["Meditación", "Respiración", "Escritura"],
    necesidades: ["Soledad", "Cambios de vida", "Sueño"],
    descripcion: "Casa holística de ejemplo para cenas de conexión y círculos pequeños frente al mar.",
    semilla: true,
  },
  {
    id: "pro-valeria-tijuana",
    nombre: "Valeria · Facilitadora",
    rol: "Facilitador/a",
    ciudad: "Tijuana",
    pais: "México",
    zona: "America/Tijuana",
    practicas: ["Reiki", "Respiración", "Runas"],
    necesidades: ["Ansiedad", "Sueño", "Burnout"],
    descripcion: "Acompañamiento corporal y energético en sesiones individuales y círculos reducidos.",
    semilla: true,
  },
  {
    id: "pro-clara-santiago",
    nombre: "Clara · Terapeuta",
    rol: "Terapeuta",
    ciudad: "Santiago",
    pais: "Chile",
    zona: "America/Santiago",
    practicas: ["Escritura", "Terapia corporal", "Meditación"],
    necesidades: ["Duelo", "Soledad", "Cambios de vida"],
    descripcion: "Procesos de duelo y transición con palabra, cuerpo y silencio.",
    semilla: true,
  },
  {
    id: "pro-ines-cdmx",
    nombre: "Inés · Coach",
    rol: "Coach",
    ciudad: "CDMX",
    pais: "México",
    zona: "America/Mexico_City",
    practicas: ["Coaching", "Journaling", "Meditación"],
    necesidades: ["Burnout", "Cambios de vida"],
    descripcion: "Acompañamiento en propósito, límites y proyectos con sentido.",
    semilla: true,
  },
];

/** Prácticas y necesidades de la Constelación (búsqueda sin acentos). */
export const nodosConstelacion: NodoConstelacion[] = [
  { id: "reiki", etiqueta: "Reiki", categoria: "practica", alias: ["energia", "sanacion"] },
  { id: "respiracion", etiqueta: "Respiración", categoria: "practica", alias: ["breathwork", "calma"] },
  { id: "duelo", etiqueta: "Duelo", categoria: "necesidad", alias: ["perdida", "despedida"] },
  { id: "coaching", etiqueta: "Coaching", categoria: "practica", alias: ["proposito", "metas"] },
  { id: "meditacion", etiqueta: "Meditación", categoria: "practica", alias: ["mindfulness", "silencio"] },
  { id: "runas", etiqueta: "Runas", categoria: "practica", alias: ["oraculo", "ritual"] },
  { id: "terapia-corporal", etiqueta: "Terapia corporal", categoria: "practica", alias: ["cuerpo", "somatico"] },
  { id: "escritura", etiqueta: "Escritura", categoria: "practica", alias: ["journaling", "bitacora"] },
  { id: "burnout", etiqueta: "Burnout", categoria: "necesidad", alias: ["agotamiento", "cansancio"] },
  { id: "sueno", etiqueta: "Sueño", categoria: "necesidad", alias: ["insomnio", "descanso"] },
  { id: "ansiedad", etiqueta: "Ansiedad", categoria: "necesidad", alias: ["nervios", "calma"] },
  { id: "soledad", etiqueta: "Soledad", categoria: "necesidad", alias: ["compania", "tribu"] },
  { id: "cambios", etiqueta: "Mi vida está cambiando", categoria: "necesidad", alias: ["transicion", "ciclo"] },
];

/** Las seis cargas de «¿Qué llevas cargando a solas?» y la respuesta cálida de Cozy. */
export const cargasCozy: CargaCozy[] = [
  {
    id: "sueno",
    etiqueta: "No puedo dormir…",
    respuesta:
      "La noche se siente más larga cuando la mente no encuentra dónde posarse. No tienes que arreglarlo sola: podemos empezar por una respiración corta y, cuando tu ciudad abra, acompañarte en un círculo de calma.",
    sugerencia: {
      tipo: "casa",
      titulo: "Casa del Agua · Círculo de respiración (Mérida)",
      destino: "#casas",
      detalle: "Ejemplo / Semilla · patrón de horario por confirmar",
    },
  },
  {
    id: "duelo",
    etiqueta: "Perdí a alguien…",
    respuesta:
      "Siento mucho lo que estás atravesando. El duelo no tiene prisa ni forma correcta; a veces solo hace falta un lugar donde no tengas que explicarlo todo. Hay círculos pequeños pensados para sostener ese silencio.",
    sugerencia: {
      tipo: "casa",
      titulo: "Casa Cordillera · Taller de duelo y escritura (Santiago)",
      destino: "#casas",
      detalle: "Ejemplo / Semilla · fecha por confirmar",
    },
  },
  {
    id: "ansiedad",
    etiqueta: "Ansiedad…",
    respuesta:
      "Gracias por nombrarlo. Bajar un cambio no es una prueba de fuerza: una práctica breve de respiración o un círculo guiado puede darte un suelo temporal mientras encuentras tu ritmo.",
    sugerencia: {
      tipo: "circulo",
      titulo: "Respiración y calma · círculo pequeño",
      destino: "#cozy",
      detalle: "Ejemplo ilustrativo · cupo 6 a 10 · sin datos reales aún",
    },
  },
  {
    id: "soledad",
    etiqueta: "Soledad…",
    respuesta:
      "A veces no hace falta una respuesta, sino una mesa donde te esperen. Las cenas de conexión y los cafés por intención existen para conocer a alguien sin tener que performar.",
    sugerencia: {
      tipo: "casa",
      titulo: "Casa Zen · Cena de conexión 2 tiempos (Rosarito)",
      destino: "#casas",
      detalle: "Ejemplo / Semilla · $750 MXN, copa opcional $150 MXN",
    },
  },
  {
    id: "burnout",
    etiqueta: "Burnout…",
    respuesta:
      "Cuando todo se siente urgente, detenerse también es una forma de cuidado. Podemos explorar pausas cortas y, si quieres, un retiro o café de propósito cuando tu ciudad tenga nodo activo.",
    sugerencia: {
      tipo: "casa",
      titulo: "Casa Mar · Retiro breve de pausa y cuerpo (Lisboa)",
      destino: "#casas",
      detalle: "Ejemplo / Semilla · fecha por confirmar",
    },
  },
  {
    id: "cambios",
    etiqueta: "Mi vida está cambiando…",
    respuesta:
      "Los cambios de ciclo piden compañía honesta, no presión. Puedes declarar tu intención y dejar que Cozy te acerque a personas y espacios que estén transitando algo parecido.",
    sugerencia: {
      tipo: "casa",
      titulo: "Casa Luz · Café de propósito y colaboración (CDMX)",
      destino: "#casas",
      detalle: "Ejemplo / Semilla · fecha por confirmar",
    },
  },
];

/** Formatea MXN sin inventar cifras: `null` → «Por confirmar». */
/** Precio en pesos, legible para personas (`$750 MXN`); `null` → «Por confirmar». */
export function precioMXN(valor: number | null | undefined): string {
  return formatMxn(valor ?? null);
}

/** Zona IANA → etiqueta humana; nunca se imprime el identificador crudo. */
export { timeZoneLabel };

/** Busca en prácticas, necesidades, alias y ciudad sin acentos. */
export function coincideTexto(valores: string[], consulta: string): boolean {
  const q = normalizar(consulta);
  if (!q) return true;
  return valores.some((valor) => normalizar(valor).includes(q));
}
