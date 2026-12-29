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
