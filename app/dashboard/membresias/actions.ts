"use server";

/**
 * Alta manual de membresía · dashboard
 *
 * El caso real: alguien paga en efectivo, por transferencia o por fuera de
 * Stripe, y hay que abrirle el acceso hoy sin tocar el webhook ni cobrar en
 * línea (Stripe live se conecta al final).
 *
 * Reglas:
 * - Solo ADMIN. Se vuelve a comprobar aquí, aunque la página ya lo haya hecho:
 *   una acción de servidor es una puerta más y se guarda sola.
 * - Se busca la `Customer` por correo. Si no existe, no se inventa: la clienta
 *   tiene que crear su cuenta para que la membresía tenga dueño.
 * - No se duplica: si ya hay una vigente, se dice y no se escribe nada.
 * - El alta queda `ACTIVE` con `paidAt` de hoy, precio 0 (cortesía/registro
 *   manual) y un año de vigencia; el detalle del pago se anota en el motivo.
 *   Con `PlanEntitlement` sembrado, esto abre `COMMUNITY_ACCESS` al instante.
 */

import { revalidatePath } from "next/cache";
import { prisma } from "../../../lib/prisma";
import { getStaffPrincipal } from "../../../lib/rbac";
import { MEMBERSHIP, membershipPeriod } from "../../../lib/data/membership";
import { registrarAuditoria } from "../../../lib/audit";
import { ENTITLEMENT_KEYS, ENTITLEMENT_LABELS, type EntitlementKey } from "../../../lib/entitlements";

export interface GrantState {
  status: "idle" | "ok" | "error";
  message: string;
}

export const EMPTY_GRANT_STATE: GrantState = { status: "idle", message: "" };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function grantMembership(
  _previous: GrantState,
  formData: FormData,
): Promise<GrantState> {
  const staff = await getStaffPrincipal();
  if (!staff || staff.role !== "ADMIN") {
    return { status: "error", message: "Solo la administradora puede dar de alta membresías." };
  }

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const note = String(formData.get("note") ?? "").trim().slice(0, 200);

  if (!EMAIL_PATTERN.test(email)) {
    return { status: "error", message: "Escribe el correo con el que se registró la clienta." };
  }

  try {
    const customer = await prisma.customer.findUnique({
      where: { email },
      select: { id: true, name: true },
    });

    if (!customer) {
      return {
        status: "error",
        message: `No encontramos una cuenta con ${email}. Pídele que cree su cuenta en /mi-cuenta y vuelve a intentarlo.`,
      };
    }

    const now = new Date();
    const current = await prisma.membership.findFirst({
      where: { customerId: customer.id, status: "ACTIVE", endsAt: { gt: now } },
      select: { id: true, endsAt: true },
    });

    if (current) {
      return {
        status: "error",
        message: `${customer.name} ya tiene una membresía vigente. Para extenderla, registra el pago desde la tabla de abajo.`,
      };
    }

    const period = membershipPeriod(now);
    const created = await prisma.membership.create({
      data: {
        customerId: customer.id,
        plan: MEMBERSHIP.id,
        price: 0,
        currency: MEMBERSHIP.currency,
        status: "ACTIVE",
        paidAt: now,
        startsAt: period.startsAt,
        endsAt: period.endsAt,
      },
      select: { id: true, endsAt: true },
    });

    console.info(
      `[membresías] Alta manual por ${staff.name ?? staff.email ?? "staff"} · ${email} · ${created.id}` +
        (note ? ` · nota: ${note}` : ""),
    );

    await registrarAuditoria({
      actorId: staff.id,
      actorEmail: staff.email,
      action: "MEMBERSHIP_GRANT_MANUAL",
      targetType: "membership",
      targetId: created.id,
      customerId: customer.id,
      reason: note,
      metadata: { plan: MEMBERSHIP.id, price: 0, endsAt: (created.endsAt ?? period.endsAt).toISOString() },
    });

    revalidatePath("/dashboard/membresias");
    revalidatePath("/dashboard/planes");
    revalidatePath("/mi-cuenta");

    const until = new Intl.DateTimeFormat("es-MX", {
      dateStyle: "long",
      timeZone: "America/Tijuana",
    }).format(created.endsAt ?? period.endsAt);

    return {
      status: "ok",
      message: `${customer.name} ya tiene acceso hasta el ${until}. La comunidad y la Academia quedan abiertas.`,
    };
  } catch (error) {
    console.error("[membresías] No se pudo dar de alta:", error);
    return {
      status: "error",
      message:
        "No pudimos guardar el alta. Revisa la conexión con la base de datos y vuelve a intentarlo.",
    };
  }
}

/* --------------------- grants por capacidad (PR A) ---------------------- */

function esFaltaDeEsquema(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const codigo = (error as { code?: unknown }).code;
  return codigo === "P2021" || codigo === "P2022";
}

const formatoFecha = (date: Date) =>
  new Intl.DateTimeFormat("es-MX", { dateStyle: "long", timeZone: "America/Tijuana" }).format(date);

/**
 * Entrega una capacidad suelta (sin Stripe y sin membresía completa):
 * nace `startsAt` hoy, vence según la duración elegida y queda auditada
 * con el motivo. Si la misma clave ya está vigente, no se duplica.
 */
export async function grantEntitlement(
  _previous: GrantState,
  formData: FormData,
): Promise<GrantState> {
  const staff = await getStaffPrincipal();
  if (!staff || staff.role !== "ADMIN") {
    return { status: "error", message: "Solo la administradora puede entregar capacidades." };
  }

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const clave = String(formData.get("entitlementKey") ?? "") as EntitlementKey;
  const durationDays = Number.parseInt(String(formData.get("durationDays") ?? "365"), 10);
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 500);

  if (!EMAIL_PATTERN.test(email)) {
    return { status: "error", message: "Escribe el correo con el que se registró la clienta." };
  }
  if (!(ENTITLEMENT_KEYS as readonly string[]).includes(clave)) {
    return { status: "error", message: "Elige una capacidad válida." };
  }
  if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 1095) {
    return { status: "error", message: "La duración debe ser entre 1 y 1095 días." };
  }
  if (reason.length < 3) {
    return { status: "error", message: "Escribe el motivo de la entrega (queda en el registro de auditoría)." };
  }

  try {
    const customer = await prisma.customer.findUnique({
      where: { email },
      select: { id: true, name: true },
    });
    if (!customer) {
      return {
        status: "error",
        message: `No encontramos una cuenta con ${email}. Pídele que cree su cuenta en /mi-cuenta y vuelve a intentarlo.`,
      };
    }

    const now = new Date();
    const vigente = await prisma.entitlementGrant.findFirst({
      where: {
        customerId: customer.id,
        entitlementKey: clave,
        revokedAt: null,
        startsAt: { lte: now },
        OR: [{ endsAt: null }, { endsAt: { gt: now } }],
      },
      select: { id: true, endsAt: true },
    });
    if (vigente) {
      return {
        status: "error",
        message: `${customer.name} ya tiene «${ENTITLEMENT_LABELS[clave]}»${vigente.endsAt ? ` hasta el ${formatoFecha(vigente.endsAt)}` : " sin vencimiento"}. Revoca la entrega actual antes de crear otra.`,
      };
    }

    const endsAt = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);
    const grant = await prisma.entitlementGrant.create({
      data: {
        customerId: customer.id,
        entitlementKey: clave,
        reason,
        startsAt: now,
        endsAt,
        grantedById: staff.id,
        grantedByEmail: staff.email,
      },
      select: { id: true },
    });

    await registrarAuditoria({
      actorId: staff.id,
      actorEmail: staff.email,
      action: "ENTITLEMENT_GRANT",
      targetType: "entitlement_grant",
      targetId: grant.id,
      customerId: customer.id,
      reason,
      metadata: { entitlementKey: clave, durationDays, endsAt: endsAt.toISOString() },
    });

    revalidatePath("/dashboard/membresias");
    revalidatePath("/mi-cuenta");

    return {
      status: "ok",
      message: `«${ENTITLEMENT_LABELS[clave]}» entregado a ${customer.name} hasta el ${formatoFecha(endsAt)}.`,
    };
  } catch (error) {
    console.error("[membresías] No se pudo entregar la capacidad:", error);
    return {
      status: "error",
      message: esFaltaDeEsquema(error)
        ? "Falta aplicar el esquema nuevo en la base (prisma db push) para guardar entregas de capacidades."
        : "No pudimos guardar la entrega. Revisa la conexión con la base de datos y vuelve a intentarlo.",
    };
  }
}

/** Revoca un grant vigente. El motivo es obligatorio en la interfaz y queda auditado. */
export async function revokeEntitlement(formData: FormData): Promise<void> {
  const staff = await getStaffPrincipal();
  if (!staff || staff.role !== "ADMIN") return;

  const grantId = String(formData.get("grantId") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 500);
  if (!grantId || reason.length < 3) return;

  try {
    const grant = await prisma.entitlementGrant.findUnique({
      where: { id: grantId },
      select: { id: true, customerId: true, entitlementKey: true, revokedAt: true },
    });
    if (!grant || grant.revokedAt) return;

    await prisma.entitlementGrant.update({
      where: { id: grantId },
      data: { revokedAt: new Date(), revokedById: staff.id, revokedByEmail: staff.email, revokeReason: reason },
    });

    await registrarAuditoria({
      actorId: staff.id,
      actorEmail: staff.email,
      action: "ENTITLEMENT_REVOKE",
      targetType: "entitlement_grant",
      targetId: grant.id,
      customerId: grant.customerId,
      reason,
      metadata: { entitlementKey: grant.entitlementKey },
    });

    revalidatePath("/dashboard/membresias");
    revalidatePath("/mi-cuenta");
  } catch (error) {
    console.error("[membresías] No se pudo revocar la capacidad:", error);
  }
}

/** Da de baja una membresía desde el dashboard, con motivo y auditoría. */
export async function revokeMembership(formData: FormData): Promise<void> {
  const staff = await getStaffPrincipal();
  if (!staff || staff.role !== "ADMIN") return;

  const membershipId = String(formData.get("membershipId") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 500);
  if (!membershipId || reason.length < 3) return;

  try {
    const membership = await prisma.membership.findUnique({
      where: { id: membershipId },
      select: { id: true, customerId: true, status: true },
    });
    if (!membership || membership.status === "CANCELED") return;

    await prisma.membership.update({
      where: { id: membershipId },
      data: { status: "CANCELED" },
    });

    await registrarAuditoria({
      actorId: staff.id,
      actorEmail: staff.email,
      action: "MEMBERSHIP_REVOKE",
      targetType: "membership",
      targetId: membership.id,
      customerId: membership.customerId,
      reason,
      metadata: { previousStatus: membership.status },
    });

    revalidatePath("/dashboard/membresias");
    revalidatePath("/dashboard/planes");
    revalidatePath("/mi-cuenta");
  } catch (error) {
    console.error("[membresías] No se pudo dar de baja la membresía:", error);
  }
}
