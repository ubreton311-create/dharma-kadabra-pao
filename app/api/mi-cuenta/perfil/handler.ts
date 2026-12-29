import { NextResponse } from "next/server";
import { memberProfileSchema, type MemberProfileDto } from "../../../../lib/member-profile";
import { prisma } from "../../../../lib/prisma";
import { getCustomerPrincipal } from "../../../../lib/rbac";

/**
 * Perfil extendido de la clienta · Fase 1 Comunidad 2027.
 *
 * - `GET /api/mi-cuenta/perfil` → `{ profile }` o `{ profile: null }` si la
 *   clienta aún no tiene fila (no crea nada: la creación al cargar es cosa
 *   de la página `/mi-cuenta/perfil`).
 * - `PUT /api/mi-cuenta/perfil` → valida con el esquema compartido y hace
 *   upsert; guardar marca `onboardingCompletedAt` la primera vez.
 *
 * La identidad es la sesión de clienta (`Customer`), la misma de
 * `/mi-cuenta` y de `Membership`.
 */
export const dynamic = "force-dynamic";

interface ProfileRow {
  id: string;
  customerId: string;
  displayName: string;
  bio: string;
  avatarUrl: string | null;
  interests: string[];
  visibility: MemberProfileDto["visibility"];
  emailActivityOptIn?: boolean | null;
  onboardingCompletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * El cliente generado de Prisma se regenera con `npx prisma generate` en cada
 * despliegue; hasta entonces su tipo no conoce `emailActivityOptIn` aunque la
 * columna ya exista en el esquema. El cast se puede retirar tras regenerar.
 */
const memberProfiles = prisma.memberProfile as unknown as {
  findUnique(args: unknown): Promise<ProfileRow | null>;
  upsert(args: unknown): Promise<ProfileRow>;
};

function toDto(row: ProfileRow): MemberProfileDto {
  return {
    id: row.id,
    customerId: row.customerId,
    displayName: row.displayName,
    bio: row.bio,
    avatarUrl: row.avatarUrl,
    interests: row.interests,
    visibility: row.visibility,
    emailActivityOptIn: row.emailActivityOptIn === true,
    onboardingCompletedAt: row.onboardingCompletedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function GET() {
  const customer = await getCustomerPrincipal();
  if (!customer) {
    return NextResponse.json({ error: "Inicia sesión para ver tu perfil." }, { status: 401 });
  }

  try {
    const profile = await memberProfiles.findUnique({
      where: { customerId: customer.id },
    });
    return NextResponse.json({ profile: profile ? toDto(profile) : null });
  } catch (error) {
    console.error("[member-profile] No se pudo leer el perfil:", error);
    return NextResponse.json({ error: "No pudimos leer tu perfil. Inténtalo de nuevo." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const customer = await getCustomerPrincipal();
  if (!customer) {
    return NextResponse.json({ error: "Inicia sesión para guardar tu perfil." }, { status: 401 });
  }

  const parsed = memberProfileSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Revisa tu perfil: nombre, bio, intereses y visibilidad deben ser válidos." },
      { status: 400 },
    );
  }
  const data = parsed.data;

  try {
    const current = await memberProfiles.findUnique({
      where: { customerId: customer.id },
      select: { onboardingCompletedAt: true },
    });
    const onboardingCompletedAt = current?.onboardingCompletedAt ?? new Date();
    const profile = await memberProfiles.upsert({
      where: { customerId: customer.id },
      create: { customerId: customer.id, ...data, onboardingCompletedAt },
      update: { ...data, onboardingCompletedAt },
    });
    return NextResponse.json({ profile: toDto(profile) });
  } catch (error) {
    console.error("[member-profile] No se pudo guardar el perfil:", error);
    return NextResponse.json({ error: "No pudimos guardar tu perfil. Inténtalo de nuevo." }, { status: 500 });
  }
}
