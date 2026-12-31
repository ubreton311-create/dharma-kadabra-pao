/**
 * Perfil extendido · Fase 1 Comunidad 2027.
 *
 * Ruta autenticada de cliente, detrás de `COMMUNITY_ENABLED` (apagado por
 * defecto: redirige a `/mi-cuenta`). Al cargar crea la fila vacía si la
 * clienta aún no tiene perfil (onboarding), sin marcarlo completado: eso
 * ocurre al guardar el formulario. Sin base de datos el formulario se
 * pinta con los datos de la sesión (mismo criterio que `/mi-cuenta`).
 */

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AutoSiteHeader } from "@/components/dk/auto-site-header";
import { SiteFooter } from "@/components/dk/site-footer";
import { MemberProfileForm } from "@/components/dk/account/member-profile-form";
import { DkToastProvider, Kicker, SectionTitle } from "@/components/dk/ui";
import { getCustomerSession } from "@/lib/customer-auth";
import { FEATURES } from "@/lib/features";
import type { MemberProfileDto } from "@/lib/member-profile";
import { prisma } from "@/lib/prisma";
import { pageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Tu perfil · Dharma Kadabra",
  description: "Tu perfil extendido de la comunidad privada de Dharma Kadabra.",
  path: "/mi-cuenta/perfil",
  image: "cuenta",
});

export default async function MiCuentaPerfilPage() {
  if (!FEATURES.FEATURE_DK_MEMBER_PROFILE) redirect("/mi-cuenta");

  const session = await getCustomerSession();
  if (!session) redirect("/mi-cuenta?callbackUrl=/mi-cuenta/perfil");

  const profile = await loadOrCreateProfile(session.id, session.name);

  return (
    <DkToastProvider>
      <AutoSiteHeader />
      <main className="bg-dk-crema text-dk-cafe">
        <section className="px-[clamp(20px,6vw,104px)] pb-[clamp(64px,9vw,120px)] pt-[118px]">
          <div className="mx-auto w-full max-w-[1000px]">
            <Link
              href="/mi-cuenta"
              className="text-[12px] font-semibold text-dk-oro-tinta underline underline-offset-4"
            >
              ← Volver a Mi Cuenta
            </Link>
            <div className="mb-10 mt-6">
              <Kicker align="left">Tu espacio personal</Kicker>
              <SectionTitle as="h1">
                Tu perfil <em className="italic text-dk-oro-tinta">extendido.</em>
              </SectionTitle>
              <p className="mt-3 max-w-[52ch] text-[14px] leading-[1.75] text-dk-humo">
                Así aparecerás en la comunidad privada: nombre visible, una bio breve,
                tus intereses y quién puede ver este perfil.
              </p>
            </div>
            <MemberProfileForm initialProfile={profile} customerName={session.name} />
          </div>
        </section>
      </main>
      <SiteFooter />
    </DkToastProvider>
  );
}

/** Lee el perfil y lo crea vacío en el primer ingreso (onboarding). */
async function loadOrCreateProfile(customerId: string, customerName: string): Promise<MemberProfileDto | null> {
  try {
    const existing = await prisma.memberProfile.findUnique({ where: { customerId } });
    const row =
      existing ??
      (await prisma.memberProfile.create({
        data: { customerId, displayName: customerName },
      }));
    return {
      id: row.id,
      customerId: row.customerId,
      displayName: row.displayName,
      bio: row.bio,
      avatarUrl: row.avatarUrl,
      interests: row.interests,
      visibility: row.visibility,
      // Columna nueva (Apéndice §4): hasta regenerar el cliente Prisma, el tipo
      // generado aún no la declara, pero la fila sí la trae.
      emailActivityOptIn: (row as { emailActivityOptIn?: boolean }).emailActivityOptIn === true,
      onboardingCompletedAt: row.onboardingCompletedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  } catch {
    // Sin base de datos (o sin la tabla aún) la página sigue siendo usable:
    // el formulario parte de los datos de la sesión.
    return null;
  }
}
