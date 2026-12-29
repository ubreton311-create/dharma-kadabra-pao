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

export type Ciudad = {
  id: string;
  nombre: string;
  pais: string;
  /** Personas en lista de espera. Si falta, no se muestra cifra. */
  espera?: number;
  /** Círculos activos. Si falta, no se muestra cifra. */
  circulos?: number;
  encuentros: string[];
};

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
    ceja: "Red social holística",
    h1a: "Encuentra a tu tribu consciente.",
    h1b: "En tu ciudad. En América. En el mundo.",
    sub: "Una red social holística para el amor, la amistad, el propósito y la práctica. Conexiones por intención y compatibilidad real, no por una foto.",
    cta1: "Solicitar acceso anticipado",
    cta2: "Ver cómo funciona",
    scroll: "Desliza",
    ficha: "Próximamente · acceso anticipado",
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
    ceja: "Expansión",
    h2: "De América al mundo",
    guia: "Sigue bajando",
    cierre: ["Empezamos en América.", "Vamos al mundo."],
    mundoT: "Mundo",
    mundoD: "Cuando América florezca, abrimos nuevas ciudades a donde haya personas que quieran conectar con presencia.",
    etiquetas: { espera: "en lista de espera", circulos: "círculos activos" },
    nota: "Abrimos por ciudad y por orden de registro. Las cifras se publican cuando hay datos reales.",
    /** Se muestra solo cuando el mapa es un carrusel (móvil o reduced-motion). */
    ayuda: "Desliza para recorrer las ciudades",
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
      intencion: "Intención principal",
      elige: "Elige una opción",
      otra: "Otra ciudad",
      otraCampo: "¿Cuál?",
    },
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
        "No. El amor consciente es una de cuatro intenciones. También hay amistad y tribu, propósito y colaboración, y práctica y sanación. Es una red de conexiones conscientes, sin prisa ni juego de apariencias.",
      ],
      [
        "¿Es solo para mujeres?",
        "Es para personas adultas que buscan conexiones conscientes. Creamos un espacio pensado desde lo femenino y sereno, abierto a quien comparte esos valores.",
      ],
      [
        "¿Cómo cuidan la seguridad?",
        "La conexión es recíproca y consentida: nadie te escribe sin que lo permitas. Los primeros encuentros son en círculos o espacios públicos, y podrás reportar o bloquear en cualquier momento.",
      ],
      [
        "¿Qué pasa con mis datos?",
        "Se usan solo para ofrecerte el servicio, con tu consentimiento y conforme a la LFPDPPP. Tú controlas qué recuerda Cozy y puedes pedir que se eliminen.",
      ],
      [
        "¿En qué ciudades abren primero?",
        "Empezamos en México y Colombia, y seguimos con el resto de América. La lista de espera define el orden: donde hay más personas registradas, abrimos primero.",
      ],
      ["¿Ya tiene costo?", "Todavía no. Por ahora solo abrimos una lista de espera, sin cobros."],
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

export const ciudadesBase: Ciudad[] = [
  { id: "tijuana", nombre: "Tijuana", pais: "México", encuentros: ["Cafés", "Caminatas"] },
  { id: "cdmx", nombre: "CDMX", pais: "México", encuentros: ["Cenas", "Círculos"] },
  { id: "guadalajara", nombre: "Guadalajara", pais: "México", encuentros: ["Cafés", "Retiros"] },
  { id: "monterrey", nombre: "Monterrey", pais: "México", encuentros: ["Caminatas", "Cenas"] },
  { id: "bogota", nombre: "Bogotá", pais: "Colombia", encuentros: ["Cafés", "Círculos"] },
  { id: "medellin", nombre: "Medellín", pais: "Colombia", encuentros: ["Caminatas", "Retiros"] },
  { id: "buenosaires", nombre: "Buenos Aires", pais: "Argentina", encuentros: ["Cenas", "Cafés"] },
  { id: "miami", nombre: "Miami", pais: "Estados Unidos", encuentros: ["Cafés", "Círculos"] },
  { id: "madrid", nombre: "Madrid", pais: "España", encuentros: ["Cenas", "Caminatas"] },
  { id: "lisboa", nombre: "Lisboa", pais: "Portugal", encuentros: ["Retiros", "Caminatas"] },
];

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
