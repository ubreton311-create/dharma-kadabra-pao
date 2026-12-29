/**
 * Landing «Red holística» · datos y copy (ES).
 *
 * Este módulo es neutro: no importa React ni nada de servidor, así que lo
 * pueden leer tanto Server Components (`secciones.tsx`) como islas cliente
 * (`hero.tsx`, `mapa.tsx`, `lista-espera.tsx`).
 *
 * Reglas de esta pieza:
 * - **Nunca cifras inventadas.** `espera` y `circulos` son opcionales: si no
 *   hay lectura real de base de datos, la ciudad se muestra «En formación»
 *   con «—» en sus dos métricas, y el copy explica de qué depende activarla.
 * - **Cualquier ciudad cuenta.** `ciudadesBase` son las ciudades sembradas por
 *   olas, pero una persona puede escribir la suya: se guarda como
 *   `CiudadElegida` (ciudad + estado/región + país + zona horaria) y aparece
 *   como tarjeta «Tu ciudad · En formación».
 * - Los perfiles del demo son ficticios (monograma, sin fotos) y la interfaz
 *   lo dice en voz alta.
 * - Nada de cobros ni correos: la lista de espera solo registra el interés.
 */
import type { CSSProperties } from "react";

export type Intencion = "amor" | "tribu" | "proposito" | "sanacion";

/** Las cuatro olas de expansión. El orden es la narrativa América → Mundo. */
export type Region = "mexico" | "latam" | "norteamerica" | "europa";

export type Ciudad = {
  id: string;
  nombre: string;
  /** Estado, provincia o región (opcional: no todas las ciudades lo usan). */
  estado?: string;
  pais: string;
  /** Zona horaria IANA: sirve para coordinar encuentros sin adivinar. */
  zona: string;
  region: Region;
  /** 1 México semilla · 2 Latinoamérica · 3 Norteamérica · 4 Europa y mundo. */
  ola: 1 | 2 | 3 | 4;
  /** Hay anfitriona local: la ciudad puede activarse sin esperar el umbral. */
  anfitriona?: boolean;
  /** Personas en lista de espera. Si falta, no se muestra cifra. */
  espera?: number;
  /** Círculos activos. Si falta, no se muestra cifra. */
  circulos?: number;
  encuentros: string[];
};

/** Ciudad escrita por la persona: puede no existir todavía en la red. */
export type CiudadElegida = {
  nombre: string;
  estado: string;
  pais: string;
  zona: string;
  region: Region | "";
  /** `true` si se eligió de la lista sembrada; `false` si la escribió. */
  conocida: boolean;
};

export type PerfilDemo = {
  nombre: string;
  ciudad: string;
  momento: string;
  practicas: string[];
  frase: string;
};

/** Orden canónico de las intenciones: el mismo en el hero, el demo y el formulario. */
export const ORDEN_INTENCIONES: Intencion[] = ["amor", "tribu", "proposito", "sanacion"];

export const regiones: { id: Region; nombre: string; corto: string; ola: string }[] = [
  { id: "mexico", nombre: "México", corto: "México", ola: "Ola 1 · semilla" },
  { id: "latam", nombre: "Latinoamérica", corto: "LatAm", ola: "Ola 2" },
  { id: "norteamerica", nombre: "Norteamérica", corto: "USA", ola: "Ola 3" },
  { id: "europa", nombre: "Europa y el mundo", corto: "Europa", ola: "Ola 4" },
];

export const olas: {
  id: 1 | 2 | 3 | 4;
  nombre: string;
  regiones: Region[];
  detalle: string;
}[] = [
  { id: 1, nombre: "México semilla", regiones: ["mexico"], detalle: "Donde nace la red: Baja California, centro y sureste." },
  { id: 2, nombre: "Latinoamérica", regiones: ["latam"], detalle: "El mismo idioma, otros cielos: de Bogotá a Santiago." },
  { id: 3, nombre: "Norteamérica", regiones: ["norteamerica"], detalle: "Puentes al norte, con la misma intención." },
  { id: 4, nombre: "Europa y el mundo", regiones: ["europa"], detalle: "Cuando haya presencia, abrimos la siguiente orilla." },
];

/** Zonas horarias ofrecidas al completar una ciudad escrita a mano. */
export const zonas: { id: string; nombre: string }[] = [
  { id: "America/Tijuana", nombre: "Pacífico · Tijuana, Ensenada, Rosarito" },
  { id: "America/Hermosillo", nombre: "Sonora · Hermosillo" },
  { id: "America/Mexico_City", nombre: "Centro de México · CDMX, Guadalajara" },
  { id: "America/Monterrey", nombre: "Noreste · Monterrey" },
  { id: "America/Merida", nombre: "Sureste · Mérida, Cancún" },
  { id: "America/Bogota", nombre: "Colombia · Bogotá, Medellín" },
  { id: "America/Lima", nombre: "Perú · Lima" },
  { id: "America/Santiago", nombre: "Chile · Santiago, Viña del Mar" },
  { id: "America/Argentina/Buenos_Aires", nombre: "Argentina · Buenos Aires" },
  { id: "America/Panama", nombre: "Panamá · Ciudad de Panamá" },
  { id: "America/New_York", nombre: "Este de USA · Miami, Nueva York" },
  { id: "America/Chicago", nombre: "Centro de USA · Chicago, Austin" },
  { id: "America/Denver", nombre: "Montaña · Denver" },
  { id: "America/Los_Angeles", nombre: "Pacífico USA · Los Ángeles, San Diego" },
  { id: "Europe/Madrid", nombre: "España · Madrid, Barcelona" },
  { id: "Europe/Lisbon", nombre: "Portugal · Lisboa" },
  { id: "Europe/London", nombre: "Reino Unido · Londres" },
  { id: "Europe/Berlin", nombre: "Europa central · Berlín" },
];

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
    buscador: {
      etiqueta: "¿Desde qué ciudad quieres conectar?",
      placeholder: "Escribe tu ciudad",
      ayuda: "Cualquier ciudad del mundo. Si todavía no está, la abrimos contigo.",
      sugerencias: "Sugerencias",
      cta: "Sumar mi ciudad",
      listo: "Tu ciudad:",
      enFormacion: "En formación",
      cambiar: "Cambiar",
      aLista: "Ir a la lista",
      libre: "La escribimos tal cual y la damos de alta contigo.",
      anuncio: (ciudad: string) => `Listo. ${ciudad} queda en formación: la abrimos al llegar al umbral.`,
    },
    intencionEtiqueta: "¿Qué buscas ahora?",
    intencionAyuda: "Elige una intención y mira cómo se encienden los nodos de la ruta.",
    constelacionNota: "Ilustración: cada punto es una persona; la ruta, un puente entre ciudades.",
    franjaEtiqueta: "Expansión por olas",
    franja: [
      { id: "mexico", nombre: "México", detalle: "Ola 1 · semilla" },
      { id: "latam", nombre: "LatAm", detalle: "Ola 2" },
      { id: "norteamerica", nombre: "USA", detalle: "Ola 3" },
      { id: "europa", nombre: "Europa", detalle: "Ola 4" },
      { id: "todas", nombre: "Mundo", detalle: "Todas las olas" },
    ] as { id: Region | "todas"; nombre: string; detalle: string }[],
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
    nota: "Abrimos por ciudad y por orden de registro: una ciudad se activa al llegar al umbral de personas en lista o cuando hay una anfitriona local. Las cifras se publican solo cuando hay datos reales.",
    /** Se muestra solo cuando el mapa es un carrusel (móvil o reduced-motion). */
    ayuda: "Desliza para recorrer las ciudades",
    filtros: { etiqueta: "Filtrar por ola o región", todas: "Todas" },
    buscar: {
      etiqueta: "Buscar ciudad",
      placeholder: "Ciudad, estado o país",
      limpiar: "Limpiar",
      cuenta: "de",
      lista: "ciudades",
    },
    olaPrefijo: "Ola",
    enFormacion: "En formación",
    estadoNota: "Se activa con el umbral de personas en lista o con una anfitriona local.",
    anfitriona: "Con anfitriona local",
    sinResultados: {
      t: "Todavía no está esa ciudad",
      p: "Escríbela arriba, en el buscador del inicio, y la damos de alta contigo.",
    },
    tuCiudad: {
      etiqueta: "Tu ciudad",
      titulo: "Tu ciudad · En formación",
      completa: "Completar mi ciudad",
      estado: "Estado o región",
      pais: "País",
      zona: "Zona horaria",
      listo: "Listo: la damos de alta contigo.",
      nota: "Con estos datos sabemos a quién avisar y a qué hora reunirnos.",
      quitar: "Quitar",
      zonaPendiente: "Zona por confirmar",
    },
    meta: { zona: "Zona horaria" },
    mundoFiltro: "Mundo",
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
    precarga: "Ciudad desde el inicio:",
    precargaNota: "Puedes cambiarla aquí o escribir otra.",
  },
  faq: {
    ceja: "Preguntas",
    h2: "Antes de entrar",
    items: [
      [
        "¿Es una app de citas?",
        "No. El amor consciente es una de cuatro intenciones; las otras tres son amistad y tribu, propósito y colaboración, y práctica y sanación. Una app de citas te muestra perfiles para elegir por foto: aquí declaras una intención y ves personas compatibles en valores, prácticas y momento de vida.",
      ],
      [
        "¿Es solo para mujeres?",
        "Es para personas adultas que buscan conexiones conscientes. La red está pensada desde lo femenino y lo sereno, y es abierta a quien comparte esos valores y ese cuidado, sin importar su género.",
      ],
      [
        "¿Cómo cuidan la seguridad?",
        "La conexión es recíproca: nadie recibe tu interés hasta que también lo exprese. Los primeros encuentros ocurren en círculos guiados o en espacios públicos, y puedes reportar o bloquear a alguien en cualquier momento sin dar explicaciones.",
      ],
      [
        "¿Qué pasa con mis datos?",
        "Se usan solo para darte el servicio, con tu consentimiento y conforme a la LFPDPPP. Tú decides qué recuerda Cozy y puedes pedir acceso, rectificación o eliminación cuando quieras; hoy la lista de espera guarda nombre, correo, ciudad e intención, nada más.",
      ],
      [
        "¿En qué ciudades abren primero?",
        "Empezamos por México (Tijuana, Rosarito, Ensenada, CDMX, Guadalajara, Monterrey y Mérida) y seguimos con Latinoamérica, Norteamérica y Europa. La lista de espera define el orden: cuando una ciudad llega al umbral de personas registradas, o cuando hay una anfitriona local, se activa. Si la tuya no está, escríbela: la damos de alta contigo.",
      ],
      [
        "¿Ya tiene costo?",
        "Todavía no. Por ahora solo abrimos una lista de espera: registrarte no cuesta, no pide tarjeta y no te compromete a nada. Cuando exista una membresía, te diremos el precio antes de pedirte cualquier dato de pago.",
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
 * Ciudades sembradas, en cuatro olas. Ninguna lleva cifras: `espera` y
 * `circulos` se rellenan solo cuando exista una lectura real de la base.
 */
export const ciudadesBase: Ciudad[] = [
  /* Ola 1 · México semilla */
  { id: "tijuana", nombre: "Tijuana", estado: "Baja California", pais: "México", zona: "America/Tijuana", region: "mexico", ola: 1, encuentros: ["Cafés", "Caminatas"] },
  { id: "rosarito", nombre: "Rosarito", estado: "Baja California", pais: "México", zona: "America/Tijuana", region: "mexico", ola: 1, encuentros: ["Playas", "Cenas"] },
  { id: "ensenada", nombre: "Ensenada", estado: "Baja California", pais: "México", zona: "America/Tijuana", region: "mexico", ola: 1, encuentros: ["Viñedos", "Caminatas"] },
  { id: "cdmx", nombre: "CDMX", estado: "Ciudad de México", pais: "México", zona: "America/Mexico_City", region: "mexico", ola: 1, encuentros: ["Cenas", "Círculos"] },
  { id: "guadalajara", nombre: "Guadalajara", estado: "Jalisco", pais: "México", zona: "America/Mexico_City", region: "mexico", ola: 1, encuentros: ["Cafés", "Retiros"] },
  { id: "monterrey", nombre: "Monterrey", estado: "Nuevo León", pais: "México", zona: "America/Monterrey", region: "mexico", ola: 1, encuentros: ["Caminatas", "Cenas"] },
  { id: "merida", nombre: "Mérida", estado: "Yucatán", pais: "México", zona: "America/Merida", region: "mexico", ola: 1, encuentros: ["Cenotes", "Cafés"] },

  /* Ola 2 · Latinoamérica */
  { id: "bogota", nombre: "Bogotá", estado: "Cundinamarca", pais: "Colombia", zona: "America/Bogota", region: "latam", ola: 2, encuentros: ["Cafés", "Círculos"] },
  { id: "medellin", nombre: "Medellín", estado: "Antioquia", pais: "Colombia", zona: "America/Bogota", region: "latam", ola: 2, encuentros: ["Caminatas", "Retiros"] },
  { id: "lima", nombre: "Lima", estado: "Lima", pais: "Perú", zona: "America/Lima", region: "latam", ola: 2, encuentros: ["Cenas", "Baños de sonido"] },
  { id: "santiago", nombre: "Santiago", estado: "Región Metropolitana", pais: "Chile", zona: "America/Santiago", region: "latam", ola: 2, encuentros: ["Cafés", "Cerros"] },
  { id: "vina-del-mar", nombre: "Viña del Mar", estado: "Valparaíso", pais: "Chile", zona: "America/Santiago", region: "latam", ola: 2, encuentros: ["Playas", "Caminatas"] },
  { id: "buenos-aires", nombre: "Buenos Aires", estado: "Ciudad Autónoma", pais: "Argentina", zona: "America/Argentina/Buenos_Aires", region: "latam", ola: 2, encuentros: ["Cenas", "Cafés"] },
  { id: "panama", nombre: "Ciudad de Panamá", estado: "Panamá", pais: "Panamá", zona: "America/Panama", region: "latam", ola: 2, encuentros: ["Cafés", "Círculos"] },

  /* Ola 3 · Norteamérica */
  { id: "miami", nombre: "Miami", estado: "Florida", pais: "Estados Unidos", zona: "America/New_York", region: "norteamerica", ola: 3, encuentros: ["Cafés", "Círculos"] },
  { id: "san-diego", nombre: "San Diego", estado: "California", pais: "Estados Unidos", zona: "America/Los_Angeles", region: "norteamerica", ola: 3, encuentros: ["Playas", "Caminatas"] },
  { id: "los-angeles", nombre: "Los Ángeles", estado: "California", pais: "Estados Unidos", zona: "America/Los_Angeles", region: "norteamerica", ola: 3, encuentros: ["Cafés", "Retiros"] },
  { id: "nueva-york", nombre: "Nueva York", estado: "Nueva York", pais: "Estados Unidos", zona: "America/New_York", region: "norteamerica", ola: 3, encuentros: ["Cenas", "Círculos"] },

  /* Ola 4 · Europa y el mundo */
  { id: "madrid", nombre: "Madrid", estado: "Comunidad de Madrid", pais: "España", zona: "Europe/Madrid", region: "europa", ola: 4, encuentros: ["Cenas", "Caminatas"] },
  { id: "barcelona", nombre: "Barcelona", estado: "Cataluña", pais: "España", zona: "Europe/Madrid", region: "europa", ola: 4, encuentros: ["Cafés", "Playas"] },
  { id: "lisboa", nombre: "Lisboa", estado: "Lisboa", pais: "Portugal", zona: "Europe/Lisbon", region: "europa", ola: 4, encuentros: ["Retiros", "Caminatas"] },
];

/** Normaliza para comparar sin acentos, mayúsculas ni espacios de sobra. */
export function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Busca una ciudad sembrada por nombre exacto y, si no, por coincidencia. */
export function buscarCiudad(texto: string, ciudades: Ciudad[] = ciudadesBase): Ciudad | undefined {
  const buscado = normalizar(texto);
  if (!buscado) return undefined;
  return (
    ciudades.find((ciudad) => normalizar(ciudad.nombre) === buscado) ??
    ciudades.find((ciudad) => normalizar(ciudad.nombre).startsWith(buscado)) ??
    ciudades.find((ciudad) => normalizar(`${ciudad.nombre} ${ciudad.estado ?? ""} ${ciudad.pais}`).includes(buscado))
  );
}

/** Convierte una ciudad sembrada en la selección que viaja por la landing. */
export function elegidaDeCiudad(ciudad: Ciudad): CiudadElegida {
  return {
    nombre: ciudad.nombre,
    estado: ciudad.estado ?? "",
    pais: ciudad.pais,
    zona: ciudad.zona,
    region: ciudad.region,
    conocida: true,
  };
}

/** Ciudad escrita a mano: se guarda completa, pero sin inventarle datos. */
export function elegidaDesdeTexto(texto: string, ciudades: Ciudad[] = ciudadesBase): CiudadElegida {
  const sembrada = buscarCiudad(texto, ciudades);
  if (sembrada) return elegidaDeCiudad(sembrada);
  return { nombre: texto.trim(), estado: "", pais: "", zona: "", region: "", conocida: false };
}

/** Texto corto de ubicación: «Rosarito, Baja California · México». */
export function ubicacionCorta(ciudad: Pick<CiudadElegida, "estado" | "pais">): string {
  return [ciudad.estado, ciudad.pais].filter(Boolean).join(" · ");
}

/**
 * Nodos de la ruta del hero. Las coordenadas son porcentajes del lienzo y la
 * intención solo decide qué nodos se encienden: no hay cifras ni promesas.
 */
export const rutaHero: { id: string; nombre: string; x: number; y: number; int: Intencion[] }[] = [
  { id: "tijuana", nombre: "Tijuana", x: 7, y: 62, int: ["amor", "tribu"] },
  { id: "cdmx", nombre: "CDMX", x: 19, y: 77, int: ["tribu", "proposito"] },
  { id: "bogota", nombre: "Bogotá", x: 33, y: 88, int: ["amor", "sanacion"] },
  { id: "lima", nombre: "Lima", x: 43, y: 70, int: ["sanacion", "proposito"] },
  { id: "santiago", nombre: "Santiago", x: 52, y: 88, int: ["tribu", "amor"] },
  { id: "miami", nombre: "Miami", x: 63, y: 56, int: ["proposito", "tribu"] },
  { id: "madrid", nombre: "Madrid", x: 80, y: 32, int: ["amor", "proposito", "sanacion"] },
  { id: "mundo", nombre: "Mundo", x: 92, y: 12, int: ["amor", "tribu", "proposito", "sanacion"] },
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
  /** Estado, provincia o región escrita por la persona (opcional). */
  estado?: string;
  pais?: string;
  /** Zona horaria IANA (opcional). */
  zona?: string;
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
