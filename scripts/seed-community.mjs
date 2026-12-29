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
 *   grupo por su `slug`: correrlo dos veces no duplica nada.
 * - **No toca a nadie más.** No crea membresías, ni invitaciones, ni permisos
 *   de moderación. El acceso sigue dependiendo de `COMMUNITY_ACCESS`.
 * - **Respeta el esquema.** Todas las filas nacen `PUBLISHED` y sin moderación.
 *
 * Uso (con `DATABASE_URL` y el esquema aplicado):
 *   npm run db:push
 *   npm run seed:community            # siembra
 *   npm run seed:community -- --dry-run   # solo informa qué haría
 *
 * La cuenta de Paola se busca por correo (`PAOLA_EMAIL`, por defecto el de
 * marca). Si no existe como `Customer`, el script lo dice y no inventa una
 * cuenta con contraseña: esa decisión es de la administradora.
 */
import { PrismaClient } from "../src/generated/prisma/index.js";

const prisma = new PrismaClient();
const dryRun = process.argv.includes("--dry-run");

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

async function findAuthor() {
  return prisma.customer.findFirst({
    where: { email: { equals: PAOLA_EMAIL, mode: "insensitive" } },
    select: { id: true, name: true },
  });
}

async function seedPosts(authorId) {
  let created = 0;
  for (const body of WELCOME_POSTS) {
    const existing = await prisma.post.findFirst({
      where: { authorId, body, visibility: "COMMUNITY" },
      select: { id: true },
    });
    if (existing) continue;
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

    const row = existing ?? (await prisma.communityGroup.create({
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

try {
  const author = await findAuthor();
  if (!author) {
    console.error(
      `[seed:community] No hay ninguna Customer con el correo ${PAOLA_EMAIL}.\n` +
        "  Crea primero la cuenta de la autora (o pasa PAOLA_EMAIL=...) y vuelve a correr el seed.\n" +
        "  No inventamos cuentas con contraseña: eso lo decide la administradora.",
    );
    process.exitCode = 1;
  } else {
    // Aseguramos un nombre visible coherente sin pisar uno ya elegido.
    const profile = await prisma.memberProfile.findUnique({ where: { customerId: author.id } });
    if (!profile && !dryRun) {
      await prisma.memberProfile.create({
        data: { customerId: author.id, displayName: PAOLA_NAME, visibility: "PUBLIC" },
      });
    }

    const welcome = await seedPosts(author.id);
    const groups = await seedGroups(author.id);

    console.log(
      `[seed:community] ${dryRun ? "(dry-run) " : ""}autora ${author.name} · ` +
        `${welcome} publicaciones de bienvenida y ${groups.groups} grupos nuevos ` +
        `con ${groups.posts} publicaciones de apertura.`,
    );
  }
} finally {
  await prisma.$disconnect();
}
