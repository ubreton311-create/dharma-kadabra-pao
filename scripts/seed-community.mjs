/**
 * Seed de la comunidad · Fase 2 Comunidad 2027 (Apéndice §3).
 *
 * Deja el feed con contenido inicial escrito por Paola: cinco publicaciones de
 * bienvenida en el muro general y tres conversaciones abiertas (grupos
 * públicos). Sin esto, la primera clienta con acceso encuentra un feed vacío y
 * no hay ejemplo de tono ni de uso.
 *
 * Reglas:
 * - **Idempotente.** Cada publicación se reconoce por autora + texto y cada
 *   grupo por su `slug`: correrlo dos veces no duplica nada. Por eso un segundo
 *   run informa «0 nuevas» cuando el contenido ya estaba: no es un fallo.
 * - **No toca a nadie más.** No crea membresías, ni invitaciones, ni permisos
 *   de moderación. El acceso sigue dependiendo de `COMMUNITY_ACCESS`.
 * - **Respeta el esquema.** Todas las filas nacen `PUBLISHED` y sin moderación.
 * - **Nada de flags.** El seed no mira `FEATURE_DK_*`: siembra igual con los
 *   flags apagados. Que el feed se vea o no es otra puerta (flag + sesión +
 *   membresía).
 *
 * Uso (con `DATABASE_URL` y el esquema aplicado):
 *   npm run db:push
 *   npm run seed:community                  # siembra lo que falte
 *   npm run seed:community -- --report      # solo lee: inventario + qué haría
 *   npm run seed:community -- --dry-run     # igual que --report (compatibilidad)
 *   npm run seed:community -- --reset --yes # borra SOLO lo que creó este seed y vuelve a sembrar
 *
 * La cuenta de Paola se busca por correo (`PAOLA_EMAIL`, por defecto el de
 * marca) **en `Customer`**, que es la cuenta de clienta; el correo de una
 * `User` del equipo no sirve. Si no existe como `Customer`, el script lo dice y
 * no inventa una cuenta con contraseña: esa decisión es de la administradora.
 */
import { PrismaClient } from "../src/generated/prisma/index.js";

const prisma = new PrismaClient();

const argv = new Set(process.argv.slice(2));
const dryRun = argv.has("--dry-run") || argv.has("--report");
const reset = argv.has("--reset");
const confirmed = argv.has("--yes");

const PAOLA_EMAIL = (process.env.PAOLA_EMAIL ?? "hola@dharmakadabra.mx").trim().toLowerCase();
const PAOLA_NAME = (process.env.PAOLA_NAME ?? "Paola Breton").trim();

/** Muro general: cinco publicaciones de bienvenida, en orden de lectura. */
const WELCOME_POSTS = [
  "Bienvenida a la comunidad de Dharma Kadabra. Este es un espacio pequeño y privado: aquí no hay algoritmo, hay personas. Preséntate cuando quieras, con el nombre que elijas.",
  "Una regla que nos cuidará a todas: lo que se comparte aquí se queda aquí. Si algo te resonó, llévalo a tu práctica; si algo te dolió, dilo en el hilo con cuidado.",
  "Mi práctica de esta semana: encender una vela antes de escribir mi diario. No por ritual vacío, sino para recordar que el momento es intencional. ¿Cuál es la tuya?",
  "Si vienes por primera vez a las runas o a los registros akáshicos, no necesitas saber nada. Pregunta sin miedo: aquí todas empezamos sin saber.",
  "Recordatorio amable: la comunidad no sustituye terapia ni atención médica. Cuando algo es urgente, se atiende fuera y con profesionales. Cuidarnos también es eso.",
];

/** Conversaciones abiertas: grupos de feed con su primera publicación. */
const OPEN_GROUPS = [
  {
    slug: "circulo-de-luna",
    name: "Círculo de Luna",
    description: "Prácticas, rituales y registro de las lunas del año. Comparte tu bitácora.",
    firstPost:
      "Abrimos este espacio para las lunas: la nueva para intenciones, la llena para gratitud. Empieza contando con qué luna te toca trabajar este mes.",
  },
  {
    slug: "runas-del-dia",
    name: "Runas del día",
    description: "Una runa al día, una pregunta al día. Sin respuestas cerradas.",
    firstPost:
      "Hoy saqué Fehu y me preguntó por lo que ya tengo en lugar de lo que me falta. ¿Qué runa salió en tu tirada de hoy?",
  },
  {
    slug: "primeros-pasos",
    name: "Primeros pasos",
    description: "Para quien acaba de entrar: dudas básicas, sin preguntas tontas.",
    firstPost:
      "Si es tu primera semana, este es el hilo para preguntar lo que sea: cómo se publica, cómo se responde un comentario, cómo se guarda una publicación.",
  },
];

const GROUP_SLUGS = OPEN_GROUPS.map((group) => group.slug);
/** Todos los textos que este seed escribe: sirven para reconocerlos y borrarlos. */
const SEED_BODIES = [...WELCOME_POSTS, ...OPEN_GROUPS.map((group) => group.firstPost)];

const log = (message) => console.log(`[seed:community] ${message}`);

/** Host de la base que se está tocando: la confusión típica es mirar otra. */
function databaseLabel() {
  const raw = process.env.DATABASE_URL;
  if (!raw) return "DATABASE_URL no definida";
  try {
    const url = new URL(raw);
    return `${url.hostname}${url.pathname}`;
  } catch {
    return "DATABASE_URL con formato no reconocido";
  }
}

async function findAuthor() {
  return prisma.customer.findFirst({
    where: { email: { equals: PAOLA_EMAIL, mode: "insensitive" } },
    select: { id: true, name: true, email: true },
  });
}

/** Inventario: qué del contenido de apertura ya existe para esta autora. */
async function inventory(authorId) {
  const welcome = [];
  for (const body of WELCOME_POSTS) {
    const row = await prisma.post.findFirst({
      where: { authorId, body, visibility: "COMMUNITY" },
      select: { id: true },
    });
    if (row) welcome.push(body);
  }

  const groups = await prisma.communityGroup.findMany({
    where: { slug: { in: GROUP_SLUGS } },
    select: { id: true, slug: true },
  });

  let openings = 0;
  for (const group of OPEN_GROUPS) {
    const row = groups.find((candidate) => candidate.slug === group.slug);
    if (!row) continue;
    const post = await prisma.post.findFirst({
      where: { groupId: row.id, authorId, body: group.firstPost },
      select: { id: true },
    });
    if (post) openings += 1;
  }

  return { welcome, groups, openings };
}

async function seedPosts(authorId, existingBodies) {
  let created = 0;
  for (const body of WELCOME_POSTS) {
    if (existingBodies.includes(body)) continue;
    if (dryRun) {
      created += 1;
      continue;
    }
    await prisma.post.create({
      data: { authorId, body, visibility: "COMMUNITY", status: "PUBLISHED" },
    });
    created += 1;
  }
  return created;
}

async function seedGroups(authorId) {
  let groups = 0;
  let posts = 0;

  for (const group of OPEN_GROUPS) {
    const existing = await prisma.communityGroup.findUnique({
      where: { slug: group.slug },
      select: { id: true },
    });

    if (!existing && dryRun) {
      groups += 1;
      posts += 1;
      continue;
    }

    const row =
      existing ??
      (await prisma.communityGroup.create({
        data: {
          slug: group.slug,
          name: group.name,
          description: group.description,
          visibility: "PUBLIC",
          createdById: authorId,
          memberCount: 0,
        },
        select: { id: true },
      }));
    if (!existing) groups += 1;

    const posted = await prisma.post.findFirst({
      where: { groupId: row.id, authorId, body: group.firstPost },
      select: { id: true },
    });
    if (!posted) {
      if (!dryRun) {
        await prisma.post.create({
          data: {
            authorId,
            groupId: row.id,
            body: group.firstPost,
            visibility: "GROUP",
            status: "PUBLISHED",
          },
        });
      }
      posts += 1;
    }
  }

  return { groups, posts };
}

/**
 * Borra **solo** lo que escribe este seed: las publicaciones de la autora cuyo
 * texto es exactamente uno de los de apertura, y los grupos del seed que queden
 * sin publicaciones y sin miembros (si alguien ya conversó ahí, se conserva).
 */
async function resetSeed(authorId) {
  const posts = await prisma.post.findMany({
    where: { authorId, body: { in: SEED_BODIES } },
    select: { id: true },
  });
  if (posts.length > 0) {
    await prisma.post.deleteMany({ where: { id: { in: posts.map((post) => post.id) } } });
  }

  const groups = await prisma.communityGroup.findMany({
    where: { slug: { in: GROUP_SLUGS } },
    select: { id: true, slug: true, _count: { select: { posts: true, memberships: true } } },
  });
  const removable = groups.filter(
    (group) => group._count.posts === 0 && group._count.memberships === 0,
  );
  if (removable.length > 0) {
    await prisma.communityGroup.deleteMany({
      where: { id: { in: removable.map((group) => group.id) } },
    });
  }

  const kept = groups
    .filter((group) => !removable.some((candidate) => candidate.id === group.id))
    .map((group) => group.slug);

  return { posts: posts.length, groups: removable.map((group) => group.slug), kept };
}

/** Cuerpo del seed: todo lo que necesita hablar con la base. */
async function main() {
  log(`base: ${databaseLabel()}`);

  if (reset && !confirmed) {
    console.error(
      "[seed:community] --reset borra contenido. Confírmalo con --yes:\n" +
        "  npm run seed:community -- --reset --yes",
    );
    process.exitCode = 1;
    return;
  }

  const author = await findAuthor();

  if (!author) {
    const staff = await prisma.user
      .findFirst({
        where: { email: { equals: PAOLA_EMAIL, mode: "insensitive" } },
        select: { id: true },
      })
      .catch(() => null);
    console.error(
      `[seed:community] No hay ninguna Customer con el correo ${PAOLA_EMAIL}.\n` +
        (staff
          ? "  Ese correo existe en User (equipo), no en Customer: el seed publica como clienta.\n"
          : "") +
        "  Opciones:\n" +
        "    1) crear la cuenta de clienta con ese correo en /mi-cuenta (registro) y volver a correr el seed;\n" +
        "    2) pasar PAOLA_EMAIL=<correo de una Customer existente> npm run seed:community;\n" +
        '    3) ver qué clientas hay: SELECT id, email, name FROM "Customer" ORDER BY "createdAt";',
    );
    process.exitCode = 1;
    return;
  }

  log(`autora: ${author.name} <${author.email}> · id ${author.id}`);

  if (reset) {
    const removed = await resetSeed(author.id);
    log(
      `reset: ${removed.posts} publicaciones de apertura borradas · ` +
        `${removed.groups.length} grupos borrados` +
        (removed.kept.length > 0
          ? ` · conservados (ya tienen actividad): ${removed.kept.join(", ")}`
          : ""),
    );
  }

  const before = await inventory(author.id);
  log(
    `inventario previo: ${before.welcome.length}/${WELCOME_POSTS.length} publicaciones de bienvenida · ` +
      `${before.groups.length}/${OPEN_GROUPS.length} grupos · ${before.openings}/${OPEN_GROUPS.length} aperturas de grupo`,
  );

  if (!dryRun) {
    // Aseguramos un nombre visible coherente sin pisar uno ya elegido.
    const profile = await prisma.memberProfile.findUnique({ where: { customerId: author.id } });
    if (!profile) {
      await prisma.memberProfile.create({
        data: { customerId: author.id, displayName: PAOLA_NAME, visibility: "PUBLIC" },
      });
    }
  }

  const welcome = await seedPosts(author.id, before.welcome);
  const groups = await seedGroups(author.id);

  log(
    `${dryRun ? "(solo lectura) " : ""}creadas: ${welcome} publicaciones de bienvenida · ` +
      `${groups.groups} grupos nuevos con ${groups.posts} publicaciones de apertura`,
  );

  if (welcome === 0 && groups.groups === 0 && groups.posts === 0) {
    const after = await inventory(author.id);
    const complete =
      after.welcome.length === WELCOME_POSTS.length &&
      after.groups.length === OPEN_GROUPS.length &&
      after.openings === OPEN_GROUPS.length;
    log(
      complete
        ? "nada que hacer: el contenido de apertura ya estaba sembrado (el seed es idempotente). " +
            "Si no lo ves en la app, revisa FEATURE_DK_COMMUNITY y que la clienta tenga COMMUNITY_ACCESS."
        : "nada creado y el inventario no cuadra: revisa permisos de la base o vuelve a correr el seed.",
    );
  }
}

try {
  await main();
} catch (error) {
  // Lo más común aquí es una DATABASE_URL equivocada o una base sin el esquema.
  console.error(
    `[seed:community] No se pudo completar contra ${databaseLabel()}: ${
      error instanceof Error ? error.message : String(error)
    }`,
  );
  console.error(
    "  Revisa DATABASE_URL, que el esquema esté aplicado (npm run db:push) y que existan las tablas de Fase 2.",
  );
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
