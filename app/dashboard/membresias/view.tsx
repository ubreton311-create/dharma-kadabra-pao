/**
 * Dashboard · Membresías
 *
 * Foco operativo: quién tiene acceso hoy, a quién le falta cobrar y cómo se
 * da de alta a alguien que pagó por fuera. «Registrar pago» sobre una solicitud
 * pendiente ya existía; el alta manual por correo es lo nuevo y no toca el
 * webhook de Stripe.
 */

import { redirect } from "next/navigation";
import { BadgeCheck, Crown, Sparkles } from "lucide-react";
import { MembershipActions } from "../../../components/dashboard/membership-actions";
import { ManualGrant } from "../../../components/dashboard/manual-grant";
import { Stat, StatGrid } from "../../../components/dashboard/stat";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../components/ui/table";
import { MEMBERSHIP, membershipState, type MembershipState } from "../../../lib/data/membership";
import { FEATURES } from "../../../lib/features";
import { prisma } from "../../../lib/prisma";
import { DASHBOARD_HOME_BY_ROLE, getStaffPrincipal } from "../../../lib/rbac";
import { isRouteAllowedForRole } from "../../../lib/rbac-config";
import { paymentsReady } from "../../../lib/payments";

export const dynamic = "force-dynamic";

const STATE: Record<MembershipState, { label: string; className: string }> = {
  PENDING: { label: "Por cobrar", className: "bg-dk-arena text-dk-oro-tinta" },
  ACTIVE: { label: "Activa", className: "bg-[#e2f0e4] text-[#22603a]" },
  EXPIRED: { label: "Vencida", className: "bg-dk-arena text-dk-humo" },
  CANCELED: { label: "Dada de baja", className: "bg-[#f7e6e0] text-[#8a3522]" },
};

const shortDate = (date: Date | null) =>
  date
    ? new Intl.DateTimeFormat("es-MX", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "America/Tijuana",
      }).format(date)
    : "—";

export default async function MembresiasDashboardPage() {
  const staff = await getStaffPrincipal();
  if (!staff) redirect("/login?callbackUrl=/dashboard/membresias");
  if (staff.role !== "ADMIN" || !isRouteAllowedForRole(staff.role, "/dashboard/membresias")) {
    redirect(DASHBOARD_HOME_BY_ROLE[staff.role]);
  }

  let rows: Array<{
    id: string;
    plan: string;
    price: number;
    currency: string;
    status: "PENDING" | "ACTIVE" | "CANCELED";
    endsAt: Date | null;
    createdAt: Date;
    customer: { name: string; email: string };
  }> = [];
  let failed = false;
  try {
    rows = await prisma.membership.findMany({
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 200,
      include: { customer: { select: { name: true, email: true } } },
    });
  } catch (error) {
    console.error("No se pudieron leer las membresías:", error);
    failed = true;
  }

  const now = new Date();
  const states = rows.map((row) => membershipState(row, now));
  const count = (state: MembershipState) => states.filter((value) => value === state).length;
  const active = rows.filter((row, index) => states[index] === "ACTIVE");
  const nextToExpire = [...active]
    .filter((row) => row.endsAt)
    .sort((a, b) => (a.endsAt?.getTime() ?? 0) - (b.endsAt?.getTime() ?? 0))[0];

  return (
    <div className="mx-auto max-w-7xl space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-[.28em] text-dk-oro-tinta">
            Membresías · Altas y vigencia
          </p>
          <h1 className="font-display text-4xl text-dk-cafe">Quién tiene acceso</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-dk-humo">
            El plan es <strong className="font-semibold">{MEMBERSHIP.name}</strong>. Abre comunidad,
            círculos y Academia. Aquí se registran los pagos recibidos por fuera y se dan altas
            manuales; Stripe en vivo se conecta al final.
          </p>
        </div>
        <span className="rounded-full border border-dk-linea bg-white px-3 py-1 text-xs text-dk-humo">
          {count("ACTIVE")} activas · {count("PENDING")} por cobrar
        </span>
      </header>

      {failed ? (
        <div role="alert" className="rounded-[26px] border border-[#c8694b]/40 bg-[#f9ece8] px-5 py-4 text-sm text-[#8a3522]">
          No se pudieron leer las membresías. Si acabas de desplegar, falta aplicar la migración de
          membresías o la base está inaccesible.
        </div>
      ) : null}

      {!paymentsReady() ? (
        <div className="rounded-[26px] border border-dk-oro/50 bg-dk-oro/10 px-5 py-4 text-sm leading-6 text-dk-cafe">
          <strong className="font-semibold">Cobro en línea pendiente.</strong> Sin las claves de
          Stripe, las solicitudes se guardan sin cobrar. Usa «Registrar pago» o el alta manual; no
          hace falta tocar el webhook.
        </div>
      ) : null}

      <StatGrid>
        <Stat label="Activas" value={count("ACTIVE")} hint="Con acceso a la comunidad hoy" tone="gold" />
        <Stat label="Por cobrar" value={count("PENDING")} hint="Solicitudes esperando pago" />
        <Stat
          label="Vencidas"
          value={count("EXPIRED")}
          hint="El año terminó; se renueva registrando el pago"
        />
        <Stat
          label="Próxima a vencer"
          value={nextToExpire?.endsAt ? shortDate(nextToExpire.endsAt) : "—"}
          hint={nextToExpire ? nextToExpire.customer.name : "Sin membresías activas"}
        />
      </StatGrid>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card className="min-w-0">
          <CardHeader className="flex-row flex-wrap items-end justify-between gap-3">
            <div>
              <CardTitle>Membresías</CardTitle>
              <CardDescription>De la más reciente a la más antigua.</CardDescription>
            </div>
            {FEATURES.FEATURE_DK_COMMUNITY ? (
              <span className="flex items-center gap-1.5 rounded-full bg-dk-oro/15 px-3 py-1 text-[11px] text-dk-oro-tinta">
                <Sparkles size={12} aria-hidden="true" /> Comunidad encendida
              </span>
            ) : (
              <span className="rounded-full bg-dk-arena px-3 py-1 text-[11px] text-dk-humo">
                Comunidad apagada por flag
              </span>
            )}
          </CardHeader>
          <CardContent>
            {rows.length === 0 && !failed ? (
              <div className="rounded-[24px] border border-dashed border-dk-oro/45 bg-dk-arena/30 px-6 py-10 text-center">
                <span className="mx-auto grid size-12 place-items-center rounded-full border border-dk-oro/40 bg-white text-dk-oro-tinta">
                  <BadgeCheck size={20} strokeWidth={1.5} aria-hidden="true" />
                </span>
                <p className="mt-4 font-display text-xl text-dk-cafe">Todavía no hay membresías</p>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-dk-humo">
                  Cuando alguien la pida desde /planes aparecerá aquí, o puedes dar de alta a una
                  clienta con el formulario de la derecha.
                </p>
              </div>
            ) : (
              <div className="min-w-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Clienta</TableHead>
                      <TableHead>Alta</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead>Vence</TableHead>
                      <TableHead className="text-right">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row, index) => {
                      const state = states[index];
                      return (
                        <TableRow key={row.id}>
                          <TableCell>
                            <span className="block font-medium">{row.customer.name}</span>
                            <span className="block text-xs text-dk-humo">{row.customer.email}</span>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">{shortDate(row.createdAt)}</TableCell>
                          <TableCell>
                            <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${STATE[state].className}`}>
                              {STATE[state].label}
                            </span>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">{shortDate(row.endsAt)}</TableCell>
                          <TableCell>
                            {state === "PENDING" || state === "ACTIVE" ? (
                              <MembershipActions
                                id={row.id}
                                customer={row.customer.name}
                                pending={state === "PENDING"}
                              />
                            ) : (
                              <span className="block text-right text-xs text-dk-humo">—</span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Crown size={16} className="text-dk-oro-tinta" aria-hidden="true" />
                <CardTitle>Alta manual</CardTitle>
              </div>
              <CardDescription>
                Para quien pagó en efectivo o por transferencia. Abre el acceso al instante por un
                año, sin cobrar en línea.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ManualGrant />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Qué abre la membresía</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2 text-sm text-dk-humo">
                <li className="flex items-start gap-2">
                  <span aria-hidden="true" className="mt-1 size-1.5 shrink-0 rounded-full bg-dk-oro" />
                  Comunidad privada, grupos y comentarios.
                </li>
                <li className="flex items-start gap-2">
                  <span aria-hidden="true" className="mt-1 size-1.5 shrink-0 rounded-full bg-dk-oro" />
                  Círculos y encuentros del calendario.
                </li>
                <li className="flex items-start gap-2">
                  <span aria-hidden="true" className="mt-1 size-1.5 shrink-0 rounded-full bg-dk-oro" />
                  Academia, bitácora y memoria de Cozy.
                </li>
              </ul>
              <p className="mt-3 border-t border-dk-linea pt-3 text-[11px] leading-relaxed text-dk-humo">
                Las capacidades salen de <code className="rounded bg-dk-arena px-1 py-0.5">PlanEntitlement</code>.
                Si el alta no abre nada, revisa que <code className="rounded bg-dk-arena px-1 py-0.5">seed:entitlements</code>{" "}
                se haya corrido tras el último <code className="rounded bg-dk-arena px-1 py-0.5">db:push</code>.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
