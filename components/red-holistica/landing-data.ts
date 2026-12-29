/**
 * Landing «Red holística» · datos y copy (ES).
 *
 * Este módulo es neutro: no importa React ni nada de servidor, así que lo
 * pueden leer tanto Server Components (`secciones.tsx`) como islas cliente
 * (`match-demo.tsx`, `lista-espera.tsx`).
 *
 * Para EN: duplicar `copy` en `landing-data.en.ts` con la misma forma y
 * elegirlo por locale. `ciudadesBase` y `perfilesDemo` no son copy de marca,
 * pero sí texto de ejemplo: conviene traducirlos junto con el bloque.
 *
 * Reglas de esta pieza:
 * - Sin cifras inventadas: `espera` y `circulos` son opcionales y, si no se
 *   pasan, la ciudad simplemente no muestra números.
 * - Los perfiles del demo son ficticios (monograma, sin fotos) y la interfaz lo
 *   dice en voz alta.
 * - Nada de cobros ni correos: la lista de espera solo registra el interés.
 */
import type { CSSProperties } from "react";

export type Intencion = "amor" | "tribu" | "proposito" | "sanacion";

/** Región de apertura: el filtro visible del mapa y la Ola 4 comparte etiqueta. */
export type RegionCiudad = "mexico" | "latam" | "norteamerica" | "europa" | "mundo";

/** Ola de apertura (1 = semilla de México; 4 = Europa y Mundo). */
export type OlaCiudad = 1 | 2 | 3 | 4;

export const ETIQUETAS_OLA: Record<OlaCiudad, string> = {
  1: "Ola 1 · México semilla",
  2: "Ola 2 · Latinoamérica",
  3: "Ola 3 · Norteamérica hispana",
  4: "Ola 4 · Europa y Mundo",
};

export const ETIQUETAS_REGION: Record<RegionCiudad, string> = {
  mexico: "México",
  latam: "Latinoamérica",
  norteamerica: "Norteamérica",
  europa: "Europa",
  mundo: "Mundo",
};

/**
 * Umbral honesto de activación de una ciudad: se abre al llegar a estas
 * personas en lista de espera **o** con una anfitriona local. Es una regla
 * publicada, no una cifra de registro: nunca se muestra como si ya existieran.
 */
export const UMBRAL_CIUDAD_ACTIVA = 30;

export type Ciudad = {
  id: string;
  nombre: string;
  pais: string;
  /** Estado o región dentro del país (p. ej. «Baja California»). */
  estadoRegion?: string;
  /** Zona horaria IANA de la ciudad (p. ej. `America/Tijuana`). */
  zonaHoraria?: string;
  region: RegionCiudad;
  ola: OlaCiudad;
  /** Personas en lista de espera. Si falta, no se muestra cifra. */
  espera?: number;
  /** Círculos activos. Si falta, no se muestra cifra. */
  circulos?: number;
  encuentros: string[];
};

/**
 * Ciudad escrita por la visitante (buscador universal).
 * Si está en el catálogo, `enCatalogo` lleva su id; si no, queda registrada
 * como «Ciudad en formación» agrupada por país/región hasta alcanzar el umbral.
 */
export type CiudadVisitada = {
  nombre: string;
  estadoRegion: string;
  pais: string;
  zonaHoraria: string;
  region: RegionCiudad;
  enCatalogo: boolean;
  idCatalogo?: string;
};

/* ------------------------- buscador universal --------------------------- */

/** Minúsculas sin acentos ni diéresis: «Merida» encuentra «Mérida». */
export function normalizarTexto(texto: string): string {
  return texto
    .trim()
    .toLowerCase()
    .replace(/[áàäâ]/g, "a")
    .replace(/[éèëê]/g, "e")
    .replace(/[íìïî]/g, "i")
    .replace(/[óòöô]/g, "o")
    .replace(/[úùüû]/g, "u")
    .replace(/ñ/g, "n")
    .replace(/\s+/g, " ");
}

/**
 * Busca en el catálogo por nombre, estado/región o país, sin importar
 * acentos ni mayúsculas. Consulta vacía = todo el catálogo.
 */
export function buscarEnCatalogo(consulta: string, catalogo: readonly Ciudad[]): Ciudad[] {
  const q = normalizarTexto(consulta);
  if (!q) return [...catalogo];
  return catalogo.filter((ciudad) =>
    normalizarTexto(`${ciudad.nombre} ${ciudad.estadoRegion ?? ""} ${ciudad.pais}`).includes(q),
  );
}

/**
 * Resuelve el texto libre de una visitante a una `CiudadVisitada`.
 * Acepta «Rosarito», «Mérida, Yucatán, México» o «Santiago de Chile»;
 * si coincide con el catálogo devuelve los datos reales de esa ciudad.
 */
export function resolverCiudadTexto(
  texto: string,
  catalogo: readonly Ciudad[],
  zonaVista?: string,
): CiudadVisitada {
  const partes = texto.split(",").map((parte) => parte.trim()).filter(Boolean);
  const nombreBuscado = normalizarTexto(partes[0] ?? texto);

  const encontrada = catalogo.find((ciudad) => {
    const nombreValido = normalizarTexto(ciudad.nombre);
    return (
      nombreBuscado === nombreValido ||
      nombreBuscado === normalizarTexto(`${ciudad.nombre} ${ciudad.pais}`) ||
      (partes.length > 1 &&
        nombreBuscado === nombreValido &&
        normalizarTexto(partes[partes.length - 1] ?? "") === normalizarTexto(ciudad.pais))
    );
  });

  if (encontrada) {
    return {
      nombre: encontrada.nombre,
      estadoRegion: partes[1] && normalizarTexto(partes[1]) !== normalizarTexto(encontrada.estadoRegion ?? "") ? partes[1] : (encontrada.estadoRegion ?? ""),
      pais: encontrada.pais,
      zonaHoraria: zonaVista?.trim() || encontrada.zonaHoraria || "",
      region: encontrada.region,
      enCatalogo: true,
      idCatalogo: encontrada.id,
    };
  }

  const paisEscrito = partes.length > 1 ? partes[partes.length - 1] : "";
  return {
    nombre: partes[0] ?? texto.trim(),
    estadoRegion: partes.length > 2 ? partes[1] : "",
    pais: paisEscrito,
    zonaHoraria: zonaVista?.trim() || "",
    region: regionDesdePais(paisEscrito),
    enCatalogo: false,
  };
}

/** Región aproximada desde el nombre del país escrito (solo para agrupar). */
export function regionDesdePais(pais: string): RegionCiudad {
  const p = normalizarTexto(pais);
  if (!p) return "mundo";
  if (/mexico|mexicano/.test(p)) return "mexico";
  if (/estados unidos|usa|ee\.uu|canada/.test(p)) return "norteamerica";
  if (/espana|portugal|reino unido|alemania|francia|italia|paises bajos|irlanda/.test(p)) return "europa";
  if (/colombia|chile|argentina|peru|panama|costa rica|venezuela|ecuador|bolivia|paraguay|uruguay|guatemala|honduras|el salvador|nicaragua|cuba|republica dominicana/.test(p)) return "latam";
  return "mundo";
}

/** Estado honesto de una ciudad para su tarjeta: nunca inventa cifras. */
export type EstadoCiudad = {
  etiqueta: string;
  detalle: string;
  activa: boolean;
};

export function estadoDeCiudad(
  ciudad: Pick<Ciudad, "nombre" | "espera">,
): EstadoCiudad {
  if (ciudad.espera == null) {
    return {
      etiqueta: "En formación · Por confirmar",
      detalle: `Sé de las primeras en ${ciudad.nombre}`,
      activa: false,
    };
  }
  if (ciudad.espera <= 0) {
    return {
      etiqueta: "En formación · 0 interesadas",
      detalle: `Sé de las primeras en ${ciudad.nombre}`,
      activa: false,
    };
  }
  if (ciudad.espera >= UMBRAL_CIUDAD_ACTIVA) {
    return {
      etiqueta: `Activándose · ${ciudad.espera} interesadas`,
      detalle: "Ya alcanzó el umbral: abre muy pronto",
      activa: true,
    };
  }
  return {
    etiqueta: `En formación · ${ciudad.espera} interesadas`,
    detalle: `Faltan ${UMBRAL_CIUDAD_ACTIVA - ciudad.espera} para activar ${ciudad.nombre}`,
    activa: false,
  };
}

export type PerfilDemo = {
  nombre: string;
  ciudad: string;
  momento: string;
  practicas: string[];
  frase: string;
};

/** Orden canónico de las intenciones: el mismo en el demo, el formulario y el mapa. */
export const ORDEN_INTENCIONES: Intencion[] = ["amor", "tribu", "proposito", "sanacion"];

export const copy = {
  marca: "Dharma Kadabra",
  nav: {
    items: [
      ["Manifiesto", "#manifiesto"],
      ["Cómo funciona", "#como-funciona"],
      ["Ciudades", "#ciudades"],
      ["Círculos", "#circulos"],
      ["Cozy", "#cozy"],
    ] as [string, string][],
    cta: "Lista de espera",
    /** Enlace de regreso al sitio principal. */
    inicio: "Volver al inicio",
  },
  hero: {
    ceja: "Red social holística · De América al mundo",
    h1a: "Encuentra a tu tribu consciente.",
    h1b: "En tu ciudad. En América. En el mundo.",
    sub: "Una red social holística para el amor consciente, la amistad y la tribu, el propósito y la práctica. Conexiones por intención y compatibilidad real —valores, momento de vida y ciudad—, no por una foto.",
    cta1: "Solicitar acceso anticipado",
    cta2: "Ver cómo funciona",
    scroll: "Desliza",
    ficha: "Próximamente · acceso anticipado",
    intencionTitulo: "¿Qué quieres conectar hoy?",
    intencionAyuda: "Elige una intención y mira cómo se ilumina la ruta.",
    rutaTitulo: "La ruta de apertura",
    rutaAyuda: "De Tijuana y Rosarito al mundo, ciudad a ciudad.",
    ciudadTitulo: "¿Desde qué ciudad quieres conectar?",
    ciudadPlaceholder: "Ej. Rosarito, Mérida o Santiago de Chile",
    ciudadBoton: "Ir a la lista",
    ciudadVacia: "Escribe tu ciudad para continuar.",
    ciudadOk: "Perfecto: te llevamos a la lista con tu ciudad lista.",
    ciudadEjemplos: "Prueba con",
    confianza: "México · Latinoamérica · USA hispano · Europa · Mundo — apertura por ciudad y orden de registro",
  },
  intenciones: {
    amor: { t: "Amor consciente", d: "Una pareja que camina contigo, no que te distrae." },
    tribu: { t: "Amistad y tribu", d: "Personas con quienes compartir mesa, camino y silencio." },
    proposito: { t: "Propósito y colaboración", d: "Aliadas y aliados para crear lo que quieres sostener." },
    sanacion: { t: "Práctica y sanación", d: "Compañía para meditar, respirar y procesar." },
  } as Record<Intencion, { t: string; d: string }>,
  manifiesto: {
    ceja: "Por qué existe",
    h2: "Las redes actuales te muestran gente. Dharma Kadabra te conecta con personas afines a tu momento y tu intención.",
    frases: [
      "No hay un feed infinito. Hay personas en un momento de vida parecido al tuyo.",
      "No se trata de gustar. Se trata de coincidir: valores, prácticas e intención.",
      "Nadie te escribe sin que tú lo permitas. La conexión es recíproca y consentida.",
      "Del mensaje a la mesa: círculos pequeños y encuentros presenciales en tu ciudad.",
    ],
    ruido: {
      t: "Redes de ruido",
      l: ["Millones de perfiles", "Aprobación por foto", "Atención sin pausa", "Presencia a medias"],
    },
    presencia: {
      t: "Red de presencia",
      l: ["Personas afines", "Compatibilidad real", "Ritmo sereno", "Encuentros de verdad"],
    },
  },
  como: {
    ceja: "Match holístico",
    h2: "Tres pasos hacia personas que sí resuenan",
    pasos: [
      ["Declaras tu intención", "Eliges qué buscas ahora: amor consciente, amistad y tribu, propósito o práctica."],
      ["Cozy y tu perfil te acercan", "Tu perfil holístico y Cozy te muestran personas compatibles en ciudad, momento de vida, prácticas y valores."],
      ["Se encuentran", "Si el interés es mutuo, se conocen en un círculo o una experiencia presencial."],
    ] as [string, string][],
    demoTitulo: "Pruébalo",
    demoNota: "Perfiles de ejemplo, sin datos reales.",
    selector: "Elige una intención",
    pasar: "Pasar",
    interes: "Me interesa",
    recip: "La conexión es recíproca: nadie ve tu interés hasta que sea mutuo. Tú decides, sin presión.",
    avisoInteres: "Anotado. Si el interés es mutuo, te avisaremos.",
    avisoPasar: "Pasaste a la siguiente. Sin prisa.",
    fin: "Eso es todo por ahora. Una red sin prisa también sabe terminar.",
    repetir: "Ver de nuevo",
  },
  mapa: {
    ceja: "Expansión por olas",
    h2: "De América al mundo",
    guia: "Desliza para recorrer la ruta",
    cierre: ["Empezamos en América.", "Vamos al mundo."],
    mundoT: "Mundo",
    mundoD: "Cuando América florezca, abrimos nuevas ciudades a donde haya personas que quieran conectar con presencia. Tu ciudad también puede ser la primera parada.",
    etiquetas: { espera: "en lista de espera", circulos: "círculos activos" },
    nota: "Abrimos por ciudad y por orden de registro, en cuatro olas. Una ciudad se activa al llegar a 30 personas en lista de espera o con una anfitriona local. Las cifras se publican solo cuando hay datos reales.",
    ayuda: "Desliza para recorrer las ciudades",
    buscarTitulo: "Busca tu ciudad",
    buscarPlaceholder: "Escribe tu ciudad, estado o país…",
    filtros: "Filtra por región",
    todas: "Todas",
    tuCiudad: "Tu ciudad",
    tuCiudadFormacion: "Ciudad en formación",
    tuCiudadD: "La escribiste tú: queda en formación, agrupada por país y región, hasta reunir a las primeras interesadas.",
    unirme: "Unirme por esta ciudad",
    sinResultados: "Ninguna ciudad del catálogo coincide todavía.",
    sinResultadosD: "Si tu ciudad no está, créala tú: se registra como ciudad en formación y abre cuando llegue a 30 interesadas o tenga anfitriona local.",
    crearCiudad: "Crear mi ciudad en la lista",
    anterior: "Ciudad anterior",
    siguiente: "Ciudad siguiente",
    contador: "ciudades de la ruta",
  },
  circulos: {
    ceja: "Presencial",
    h2: "Se vive en persona",
    intro: "La red empieza en una pantalla y se cumple en una mesa. Círculos pequeños, encuentros con guía y un ritmo que no atropella.",
    items: [
      ["Círculos de reflexión", "Grupos de 6 a 10 personas que se reúnen a conversar, escuchar y compartir con calma.", "6–10 personas"],
      ["Encuentros por ciudad", "Cafés, caminatas y cenas para conocerse sin guion y sin presión.", "En tu ciudad"],
      ["Retiros y experiencias boutique", "Fines de semana cuidados, en espacios íntimos, para profundizar.", "Cupos limitados"],
      ["Prácticas guiadas", "Meditación, respiración y movimiento con guías humanos.", "Con guías"],
    ] as [string, string, string][],
  },
  cozy: {
    ceja: "Cozy IA",
    h2: "Una acompañante consciente, no una voz que decide por ti",
    p: "Cozy te ayuda a descubrir afinidades y a encontrar círculos y contenidos que resuenen contigo. Puede recordar lo que quieras que recuerde, solo si tú lo autorizas.",
    limites: [
      "Cozy no es Paola ni sustituye a las guías humanas.",
      "No diagnostica ni da tratamiento.",
      "No decide por ti: tú eliges a quién conocer.",
    ],
    chat: [
      ["yo", "Busco gente con quien meditar los domingos en Tijuana."],
      ["cozy", "Hay un círculo de respiración que se reúne los domingos por la mañana. ¿Quieres que te muestre quién más está interesado en esa práctica?"],
    ] as [string, string][],
    fuentes: ["Círculos · Tijuana", "Prácticas guiadas"],
    privacidad: ["Memoria de Cozy (opcional)", "Usar mis prácticas para sugerencias"],
    privTit: "Tu privacidad",
    nota: "Ejemplo ilustrativo de conversación.",
  },
  academia: {
    ceja: "Academia y evolución",
    h2: "Relaciones más sanas empiezan por ti",
    p: "Cursos, prácticas y una bitácora privada para conocerte, sostener hábitos y llegar a los demás con claridad.",
    items: [
      ["Cursos", "Aprende a tu ritmo con guías humanos."],
      ["Práctica", "Rutinas breves que se integran a tu día."],
      ["Bitácora privada", "Solo tú la lees. Es tu espacio."],
    ] as [string, string][],
    cita: "No conectamos perfiles vacíos; conectamos personas en proceso.",
  },
  espera: {
    ceja: "Acceso anticipado",
    h2: "Quiero entrar a la red",
    tarjeta: {
      t: "Lista de espera",
      p: "Abrimos por ciudad y por orden de registro. Todavía no hay cobros.",
      incluye: [
        "Prioridad de acceso en tu ciudad",
        "Invitación a los primeros círculos",
        "Tu intención y perfil holístico desde el inicio",
      ],
    },
    campos: {
      nombre: "Nombre",
      correo: "Correo",
      ciudad: "Ciudad",
      estadoRegion: "Estado o región",
      pais: "País",
      zonaHoraria: "Zona horaria (IANA)",
      zonaAyuda: "Ej. America/Tijuana, America/Merida, America/Santiago. Si no la sabes, déjala en blanco.",
      ciudadAyuda: "Empieza a escribir: si tu ciudad ya está en la ruta la verás; si no, queda como ciudad en formación.",
      intencion: "Intención principal",
      elige: "Elige una opción",
      otra: "Otra ciudad",
      otraCampo: "¿Cuál?",
    },
    desdeBusqueda: "Desde tu búsqueda en el Hero:",
    cta: "Quiero entrar a la red",
    enviando: "Enviando…",
    consentimiento: "Acepto el aviso de privacidad y que me contacten sobre mi acceso.",
    priv: "Usaremos tus datos solo para gestionar la lista de espera y avisarte del acceso, conforme a la LFPDPPP. Puedes pedir su acceso, rectificación o eliminación cuando quieras.",
    aviso: "Leer aviso de privacidad",
    ok: "Gracias. Estás en la lista. Te escribiremos cuando abramos en tu ciudad.",
    okDuplicado: "Ya estabas en la lista. Te escribiremos cuando abramos en tu ciudad.",
    okTemporal: "Gracias. Tu registro quedó en esta vista previa y es temporal hasta que conectemos la base de datos.",
    err: "No pudimos registrarte ahora. Inténtalo en unos minutos.",
    errCorreo: "Revisa tu correo: parece incompleto.",
  },
  faq: {
    ceja: "Preguntas",
    h2: "Antes de entrar",
    items: [
      [
        "¿Es una app de citas?",
        "No. El amor consciente es una de cuatro intenciones: también hay amistad y tribu, propósito y colaboración, y práctica y sanación. Es una red social holística para conocer personas afines a tu momento de vida, sin prisa, sin juego de apariencias y sin que nadie te escriba si tú no lo permites.",
      ],
      [
        "¿Es solo para mujeres?",
        "Es un espacio pensado desde lo femenino —sereno, cuidado y sin ruido— y abierto a personas adultas que comparten esos valores y buscan conexiones conscientes. La red se construye ciudad a ciudad, con círculos pequeños y encuentros con presencia.",
      ],
      [
        "¿Cómo cuidan la seguridad?",
        "Cuatro cuidados concretos: (1) la conexión es recíproca y consentida —nadie ve tu interés ni te escribe sin tu permiso—; (2) los primeros encuentros son círculos pequeños o espacios públicos y neutrales, nunca en casa de nadie; (3) puedes ocultar tu perfil, bloquear y reportar en cualquier momento, y los reportes los revisa una persona, no un algoritmo; (4) no compartimos tu correo ni tu teléfono con nadie.",
      ],
      [
        "¿Qué pasa con mis datos?",
        "Hoy tus datos solo sirven para la lista de espera: nombre, correo, ciudad e intención, guardados conforme a la LFPDPPP. Sirven para abrir tu ciudad en orden de registro y avisarte del acceso. No se venden ni se usan para publicidad de terceros. Puedes pedir acceso, rectificación o eliminación cuando quieras escribiéndonos. La memoria de Cozy será siempre opcional: tú autorizas qué recuerda.",
      ],
      [
        "¿En qué ciudades abren primero y cómo abren nuevas?",
        "Abrimos por olas: primero México (Tijuana, Rosarito y Ensenada, CDMX, Guadalajara, Monterrey y Mérida); después Latinoamérica (Bogotá, Medellín, Santiago de Chile, Viña del Mar, Buenos Aires, Lima, Panamá y San José); luego la Norteamérica hispana (Miami, Los Ángeles, Houston, Nueva York y Toronto) y, por último, Europa y el mundo (Madrid, Barcelona, Lisboa, Londres y Berlín). Una ciudad nueva se activa al llegar a 30 personas en lista de espera o con una anfitriona local. Si tu ciudad no está en la ruta, escríbela: queda como ciudad en formación y abre en cuanto reúna a su tribu.",
      ],
      [
        "¿Ya tiene costo?",
        "Todavía no. La lista de espera es gratuita y por ahora no hay ningún cobro. Cuando la red abra en tu ciudad te avisaremos antes de que exista cualquier plan de pago, para que decidas con calma y sin sorpresa.",
      ],
    ] as [string, string][],
  },
  cierre: {
    h2: "No estás buscando más ruido.",
    h2b: "Estás buscando a los tuyos.",
    cta: "Quiero entrar a la red",
  },
  footer: {
    lema: "Sabiduría ancestral, presencia viva.",
    legales: [
      ["Aviso de privacidad", "/aviso-de-privacidad"],
      ["Términos y condiciones", "/terminos-y-condiciones"],
      ["Política de envíos", "/politica-de-envios"],
    ] as [string, string][],
    redes: ["Instagram", "Facebook"],
    redesNota: "Próximamente",
    copy: "Todos los derechos reservados.",
  },
};

/**
 * Catálogo de apertura en cuatro olas (25 ciudades semilla).
 * Sin cifras: `espera`/`circulos` quedan ausentes hasta tener lectura real
 * de la base; la tarjeta muestra entonces «En formación · Por confirmar».
 */
export const ciudadesCatalogo: Ciudad[] = [
  // Ola 1 · México semilla
  { id: "tijuana", nombre: "Tijuana", pais: "México", estadoRegion: "Baja California", zonaHoraria: "America/Tijuana", region: "mexico", ola: 1, encuentros: ["Cafés", "Caminatas", "Círculos"] },
  { id: "rosarito", nombre: "Rosarito", pais: "México", estadoRegion: "Baja California", zonaHoraria: "America/Tijuana", region: "mexico", ola: 1, encuentros: ["Cafés", "Caminatas"] },
  { id: "ensenada", nombre: "Ensenada", pais: "México", estadoRegion: "Baja California", zonaHoraria: "America/Tijuana", region: "mexico", ola: 1, encuentros: ["Caminatas", "Cenas"] },
  { id: "cdmx", nombre: "CDMX", pais: "México", estadoRegion: "Ciudad de México", zonaHoraria: "America/Mexico_City", region: "mexico", ola: 1, encuentros: ["Cenas", "Círculos"] },
  { id: "guadalajara", nombre: "Guadalajara", pais: "México", estadoRegion: "Jalisco", zonaHoraria: "America/Mexico_City", region: "mexico", ola: 1, encuentros: ["Cafés", "Retiros"] },
  { id: "monterrey", nombre: "Monterrey", pais: "México", estadoRegion: "Nuevo León", zonaHoraria: "America/Monterrey", region: "mexico", ola: 1, encuentros: ["Caminatas", "Cenas"] },
  { id: "merida", nombre: "Mérida", pais: "México", estadoRegion: "Yucatán", zonaHoraria: "America/Merida", region: "mexico", ola: 1, encuentros: ["Cafés", "Círculos"] },
  // Ola 2 · Latinoamérica
  { id: "bogota", nombre: "Bogotá", pais: "Colombia", zonaHoraria: "America/Bogota", region: "latam", ola: 2, encuentros: ["Cafés", "Círculos"] },
  { id: "medellin", nombre: "Medellín", pais: "Colombia", zonaHoraria: "America/Bogota", region: "latam", ola: 2, encuentros: ["Caminatas", "Retiros"] },
  { id: "santiago", nombre: "Santiago de Chile", pais: "Chile", zonaHoraria: "America/Santiago", region: "latam", ola: 2, encuentros: ["Cafés", "Caminatas"] },
  { id: "vina-del-mar", nombre: "Viña del Mar", pais: "Chile", zonaHoraria: "America/Santiago", region: "latam", ola: 2, encuentros: ["Caminatas", "Retiros"] },
  { id: "buenos-aires", nombre: "Buenos Aires", pais: "Argentina", zonaHoraria: "America/Argentina/Buenos_Aires", region: "latam", ola: 2, encuentros: ["Cenas", "Cafés"] },
  { id: "lima", nombre: "Lima", pais: "Perú", zonaHoraria: "America/Lima", region: "latam", ola: 2, encuentros: ["Cafés", "Círculos"] },
  { id: "ciudad-de-panama", nombre: "Ciudad de Panamá", pais: "Panamá", zonaHoraria: "America/Panama", region: "latam", ola: 2, encuentros: ["Cenas", "Círculos"] },
  { id: "san-jose", nombre: "San José", pais: "Costa Rica", zonaHoraria: "America/Costa_Rica", region: "latam", ola: 2, encuentros: ["Caminatas", "Cafés"] },
  // Ola 3 · Norteamérica hispana
  { id: "miami", nombre: "Miami", pais: "Estados Unidos", estadoRegion: "Florida", zonaHoraria: "America/New_York", region: "norteamerica", ola: 3, encuentros: ["Cafés", "Círculos"] },
  { id: "los-angeles", nombre: "Los Ángeles", pais: "Estados Unidos", estadoRegion: "California", zonaHoraria: "America/Los_Angeles", region: "norteamerica", ola: 3, encuentros: ["Caminatas", "Cenas"] },
  { id: "houston", nombre: "Houston", pais: "Estados Unidos", estadoRegion: "Texas", zonaHoraria: "America/Chicago", region: "norteamerica", ola: 3, encuentros: ["Cafés", "Círculos"] },
  { id: "nueva-york", nombre: "Nueva York", pais: "Estados Unidos", estadoRegion: "Nueva York", zonaHoraria: "America/New_York", region: "norteamerica", ola: 3, encuentros: ["Cenas", "Retiros"] },
  { id: "toronto", nombre: "Toronto", pais: "Canadá", zonaHoraria: "America/Toronto", region: "norteamerica", ola: 3, encuentros: ["Cafés", "Caminatas"] },
  // Ola 4 · Europa y Mundo
  { id: "madrid", nombre: "Madrid", pais: "España", zonaHoraria: "Europe/Madrid", region: "europa", ola: 4, encuentros: ["Cenas", "Caminatas"] },
  { id: "barcelona", nombre: "Barcelona", pais: "España", zonaHoraria: "Europe/Madrid", region: "europa", ola: 4, encuentros: ["Cafés", "Círculos"] },
  { id: "lisboa", nombre: "Lisboa", pais: "Portugal", zonaHoraria: "Europe/Lisbon", region: "europa", ola: 4, encuentros: ["Retiros", "Caminatas"] },
  { id: "londres", nombre: "Londres", pais: "Reino Unido", zonaHoraria: "Europe/London", region: "europa", ola: 4, encuentros: ["Cenas", "Círculos"] },
  { id: "berlin", nombre: "Berlín", pais: "Alemania", zonaHoraria: "Europe/Berlin", region: "europa", ola: 4, encuentros: ["Caminatas", "Retiros"] },
];

/** Alias histórico: el catálogo completo de ciudades semilla por olas. */
export const ciudadesBase: Ciudad[] = ciudadesCatalogo;

/**
 * Ruta editorial del Hero: el recorrido América → Mundo que se dibuja en la
 * constelación dorada. El orden comercial de apertura sigue siendo por olas.
 */
export const RUTA_HERO_IDS = [
  "tijuana",
  "cdmx",
  "bogota",
  "santiago",
  "buenos-aires",
  "miami",
  "madrid",
] as const;

export type NodoRutaHero = { id: string; nombre: string; pais: string };

export function nodosRutaHero(catalogo: readonly Ciudad[] = ciudadesCatalogo): NodoRutaHero[] {
  const porId = new Map(catalogo.map((ciudad) => [ciudad.id, ciudad]));
  const primerNodo = porId.get("tijuana");
  const nodos: NodoRutaHero[] = [];
  if (primerNodo) nodos.push({ id: "tijuana-rosarito", nombre: "Tijuana · Rosarito", pais: primerNodo.pais });
  for (const id of RUTA_HERO_IDS) {
    if (id === "tijuana") continue;
    const ciudad = porId.get(id);
    if (ciudad) nodos.push({ id: ciudad.id, nombre: ciudad.nombre, pais: ciudad.pais });
  }
  nodos.push({ id: "mundo", nombre: "Mundo", pais: "Europa y más allá" });
  return nodos;
}

/* -------------------- puente Hero → Mapa → Lista de espera -------------------- */

export const CLAVE_CIUDAD_SESION = "rh-ciudad-visitada";
export const CLAVE_INTENCION_SESION = "rh-intencion";
export const EVENTO_CIUDAD = "rh-ciudad";
export const EVENTO_INTENCION = "rh-intencion";

/** Guarda la ciudad elegida en el Hero (solo en esta pestaña) y avisa al resto. */
export function anunciarCiudadVisitada(visitada: CiudadVisitada): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(CLAVE_CIUDAD_SESION, JSON.stringify(visitada));
  } catch {
    /* sesión no disponible: el evento en memoria sigue funcionando */
  }
  window.dispatchEvent(new CustomEvent(EVENTO_CIUDAD, { detail: visitada }));
}

export function anunciarIntencion(intencion: Intencion): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(CLAVE_INTENCION_SESION, intencion);
  } catch {
    /* sin sesión: el evento basta en esta misma vista */
  }
  window.dispatchEvent(new CustomEvent(EVENTO_INTENCION, { detail: intencion }));
}

export function leerCiudadVisitadaGuardada(): CiudadVisitada | null {
  if (typeof window === "undefined") return null;
  try {
    const crudo = window.sessionStorage.getItem(CLAVE_CIUDAD_SESION);
    if (!crudo) return null;
    const datos = JSON.parse(crudo) as Partial<CiudadVisitada>;
    if (!datos.nombre) return null;
    return {
      nombre: String(datos.nombre),
      estadoRegion: String(datos.estadoRegion ?? ""),
      pais: String(datos.pais ?? ""),
      zonaHoraria: String(datos.zonaHoraria ?? ""),
      region: (datos.region as RegionCiudad) ?? "mundo",
      enCatalogo: Boolean(datos.enCatalogo),
      idCatalogo: datos.idCatalogo ? String(datos.idCatalogo) : undefined,
    };
  } catch {
    return null;
  }
}

/** Lee `?ciudad=&pais=&region=&zona=&intencion=` (enlace compartido o Hero). */
export function leerCiudadDesdeUrl(): { visitada: CiudadVisitada | null; intencion: Intencion | null } {
  if (typeof window === "undefined") return { visitada: null, intencion: null };
  const params = new URLSearchParams(window.location.search);
  const ciudadTxt = params.get("ciudad")?.trim() ?? "";
  const intencionCruda = params.get("intencion") ?? "";
  const intencion = (ORDEN_INTENCIONES as string[]).includes(intencionCruda)
    ? (intencionCruda as Intencion)
    : null;
  if (!ciudadTxt) return { visitada: null, intencion };
  const visitada = resolverCiudadTexto(
    ciudadTxt,
    ciudadesCatalogo,
    params.get("zona") ?? undefined,
  );
  const pais = params.get("pais")?.trim() ?? "";
  const region = params.get("region") ?? "";
  if (pais && !visitada.pais) visitada.pais = pais;
  if ((Object.keys(ETIQUETAS_REGION) as string[]).includes(region)) {
    visitada.region = region as RegionCiudad;
  }
  return { visitada, intencion };
}

export const perfilesDemo: Record<Intencion, PerfilDemo[]> = {
  amor: [
    {
      nombre: "Valeria",
      ciudad: "Tijuana",
      momento: "Reconstruyendo con calma",
      practicas: ["Meditación", "Yoga"],
      frase: "Busco a alguien con quien el silencio también sea hogar.",
    },
    {
      nombre: "Andrés",
      ciudad: "Guadalajara",
      momento: "Nuevo ciclo",
      practicas: ["Respiración", "Senderismo"],
      frase: "Creo en el amor que se cultiva, no en el que se persigue.",
    },
    {
      nombre: "Camila",
      ciudad: "Bogotá",
      momento: "Sanando y abriendo",
      practicas: ["Escritura", "Rituales de luna"],
      frase: "Quiero compartir el camino, no llenar el vacío.",
    },
  ],
  tribu: [
    {
      nombre: "Lucía",
      ciudad: "CDMX",
      momento: "Mudanza reciente",
      practicas: ["Círculos", "Cocina consciente"],
      frase: "Extraño las sobremesas largas con gente de verdad.",
    },
    {
      nombre: "Mateo",
      ciudad: "Monterrey",
      momento: "Buscando comunidad",
      practicas: ["Caminatas", "Meditación"],
      frase: "Me gusta caminar al amanecer y conversar sin prisa.",
    },
    {
      nombre: "Isabel",
      ciudad: "Medellín",
      momento: "Creciendo en grupo",
      practicas: ["Yoga", "Cacao"],
      frase: "Una tribu es quien te sostiene y te deja ser.",
    },
  ],
  proposito: [
    {
      nombre: "Sofía",
      ciudad: "Miami",
      momento: "Lanzando un proyecto",
      practicas: ["Journaling", "Mentoría"],
      frase: "Quiero crear algo que cuide a quien lo toque.",
    },
    {
      nombre: "Diego",
      ciudad: "Buenos Aires",
      momento: "Cambio de rumbo",
      practicas: ["Meditación", "Diseño"],
      frase: "Busco aliados que trabajen con sentido.",
    },
    {
      nombre: "Renata",
      ciudad: "Tijuana",
      momento: "Emprendiendo",
      practicas: ["Respiración", "Escritura"],
      frase: "Colaborar es otra forma de cuidarnos.",
    },
  ],
  sanacion: [
    {
      nombre: "Elisa",
      ciudad: "Lisboa",
      momento: "Soltando una etapa",
      practicas: ["Respiración", "Baños de sonido"],
      frase: "Practicar acompañada me hace constante.",
    },
    {
      nombre: "Tomás",
      ciudad: "Madrid",
      momento: "Volver al cuerpo",
      practicas: ["Yoga", "Meditación"],
      frase: "Busco un grupo para sostener mi práctica.",
    },
    {
      nombre: "Marina",
      ciudad: "Tijuana",
      momento: "Procesando",
      practicas: ["Bitácora", "Rituales de luna"],
      frase: "Sanar se siente distinto cuando no es en soledad.",
    },
  ],
};

/** Registro que viaja al endpoint de la lista de espera. */
export type Registro = {
  nombre: string;
  correo: string;
  ciudad: string;
  estadoRegion?: string;
  pais?: string;
  zonaHoraria?: string;
  intencion: Intencion | "";
  origen: "red-holistica";
};

/** Configuración de la pieza (rutas reales del repositorio). */
export const config = {
  flag: "FEATURE_DK_HOLISTIC_LANDING",
  endpointWaitlist: "/api/waitlist",
  hrefPrivacidad: "/aviso-de-privacidad",
  hrefTerminos: "/terminos-y-condiciones",
  hrefInicio: "/",
  hrefLista: "#lista",
  /** Ruta pública principal y alias corto. */
  ruta: "/red-holistica",
  alias: "/conexiones",
} as const;

/** Variables CSS tipadas: `sv({ '--d': '120ms' })`. Módulo neutro: sirve en RSC y en cliente. */
export const sv = (o: Record<string, string | number>) => o as CSSProperties;
