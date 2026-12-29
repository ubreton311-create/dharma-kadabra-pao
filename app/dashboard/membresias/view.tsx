/**
 * Dashboard · Membresías
 *
 * Foco operativo: quién tiene acceso hoy, a quién le falta cobrar y cómo se
 * da de alta a alguien que pagó por fuera. «Registrar pago» sobre una solicitud
 * pendiente ya existía; el alta manual por correo es lo nuevo y no toca el
 * webhook de Stripe.
 */

import { redirect } from "next/navigation";
import { BadgeCheck, Crown, MapPin, ScrollText, Search, Sparkles } from "lucide-react";
import { MembershipActions } from "../../../components/dashboard/membership-actions";
import { ManualGrant } from "../../../components/dashboard/manual-grant";
import { EntitlementGrantForm } from "../../../components/dashboard/entitlement-grant";
import { RevokeGrant } from "../../../components/dashboard/revoke-actions";
import { Stat, StatGrid } from "../../../components/dashboard/stat";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../components/ui/table";
import { MEMBERSHIP, membershipState, type MembershipState } from "../../../lib/data/membership";
import { FEATURES } from "../../../lib/features";
import { prisma } from "../../../lib/prisma";
import { DASHBOARD_HOME_BY_ROLE, getStaffPrincipal } from "../../../lib/rbac";
import { isRouteAllowedForRole } from "../../../lib/rbac-config";
import { paymentsReady } from "../../../lib/payments";
import { ENTITLEMENT_LABELS, grantVigente, type EntitlementKey } from "../../../lib/entitlements";
import { contarInteresadasPorCiudad, type ListaEsperaDb } from "../../../lib/holistica/waitlist";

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

export default async function MembresiasDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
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

  // Búsqueda real de clientas por nombre o correo (PR A) + sus grants.
  const q = ((await searchParams).q ?? "").trim();
  type Resultado = {
    id: string;
    name: string;
    email: string;
    memberships: Array<{ id: string; status: "PENDING" | "ACTIVE" | "CANCELED"; endsAt: Date | null; plan: string }>;
  };
  let resultados: Resultado[] = [];
  let grantsPorCliente = new Map<string, Array<{
    id: string; entitlementKey: string; endsAt: Date | null; startsAt: Date; revokedAt: Date | null; reason: string;
  }>>();
  let busquedaFallida = false;
  if (q) {
    try {
      resultados = await prisma.customer.findMany({
        where: {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
          ],
        },
        take: 20,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          email: true,
          memberships: { orderBy: { createdAt: "desc" }, take: 3, select: { id: true, status: true, endsAt: true, plan: true } },
        },
      });
      const ids = resultados.map((c) => c.id);
      if (ids.length > 0) {
        const grants = await prisma.entitlementGrant.findMany({
          where: { customerId: { in: ids } },
          orderBy: { createdAt: "desc" },
          take: 100,
          select: { id: true, customerId: true, entitlementKey: true, endsAt: true, startsAt: true, revokedAt: true, reason: true },
        });
        grantsPorCliente = new Map();
        for (const grant of grants) {
          const lista = grantsPorCliente.get(grant.customerId) ?? [];
          lista.push(grant);
          grantsPorCliente.set(grant.customerId, lista);
        }
      }
    } catch (error) {
      console.error("No se pudo buscar clientas:", error);
      busquedaFallida = true;
    }
  }

  // Lista de espera por ciudad (conteo real) y auditoría reciente.
  const conteosEsperas = await contarInteresadasPorCiudad(
    prisma as unknown as ListaEsperaDb,
  ).catch(() => null);
  let auditoriaReciente: Array<{
    id: string; action: string; targetType: string; actorEmail: string | null; reason: string; createdAt: Date;
  }> = [];
  try {
    auditoriaReciente = await prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 15,
      select: { id: true, action: true, targetType: true, actorEmail: true, reason: true, createdAt: true },
    });
  } catch (error) {
    console.warn("Auditoría no legible (¿falta db push?):", error);
  }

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

      {FEATURES.FEATURE_DK_OPEN_BETA ? (
        <div role="status" className="rounded-[26px] border border-dk-oro/60 bg-dk-oro/15 px-5 py-4 text-sm leading-6 text-dk-cafe">
          <strong className="font-semibold">Modo beta abierto activo.</strong> Con{" "}
          <code>FEATURE_DK_OPEN_BETA=true</code>, cualquier clienta con sesión válida entra a
          comunidad, círculos, Academia, bitácora y memoria de Cozy sin membresía ni grant manual.
          Stripe y los roles de staff (ADMIN/moderación) no cambian. Al apagar el flag, manda de
          nuevo la membresía o el grant de cada quien.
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

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Search size={16} className="text-dk-oro-tinta" aria-hidden="true" />
            <CardTitle>Buscar clienta</CardTitle>
          </div>
          <CardDescription>
            Por nombre o correo. Desde aquí se entregan capacidades sueltas (sin Stripe) y se
            revocan las vigentes; todo queda en el registro de auditoría.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form method="get" action="/dashboard/membresias" className="flex max-w-xl gap-2">
            <input
              name="q"
              type="search"
              defaultValue={q}
              placeholder="Nombre o correo…"
              aria-label="Buscar clienta por nombre o correo"
              className="w-full rounded-xl border border-dk-linea bg-white px-3.5 py-2.5 text-sm text-dk-cafe placeholder:text-dk-humo/60 focus:border-dk-oro focus:outline-none"
            />
            <button
              type="submit"
              className="shrink-0 rounded-xl bg-dk-cafe px-4 py-2.5 text-sm font-medium text-white"
            >
              Buscar
            </button>
          </form>

          {q ? (
            busquedaFallida ? (
              <p role="alert" className="mt-4 text-sm text-[#8a3522]">
                No se pudo ejecutar la búsqueda. Revisa la conexión con la base de datos.
              </p>
            ) : resultados.length === 0 ? (
              <p className="mt-4 text-sm text-dk-humo">
                Ninguna clienta coincide con «{q}». La cuenta tiene que existir antes de entregar
                accesos.
              </p>
            ) : (
              <ul className="mt-5 space-y-4">
                {resultados.map((cliente) => {
                  const grants = grantsPorCliente.get(cliente.id) ?? [];
                  const membresiaActiva = cliente.memberships.find(
                    (m) => membershipState(m, now) === "ACTIVE",
                  );
                  return (
                    <li key={cliente.id} className="rounded-[20px] border border-dk-linea bg-white p-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-dk-cafe">{cliente.name}</span>
                        <span className="text-xs text-dk-humo">{cliente.email}</span>
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-medium ${membresiaActiva ? "bg-[#e2f0e4] text-[#22603a]" : "bg-dk-arena text-dk-humo"}`}
                        >
                          {membresiaActiva
                            ? `Membresía activa hasta ${shortDate(membresiaActiva.endsAt)}`
                            : "Sin membresía completa vigente"}
                        </span>
                      </div>

                      {grants.length > 0 ? (
                        <ul className="mt-3 space-y-2">
                          {grants.map((grant) => {
                            const vigente = grantVigente(
                              { entitlementKey: grant.entitlementKey, startsAt: grant.startsAt, endsAt: grant.endsAt, revokedAt: grant.revokedAt },
                              now,
                            );
                            const etiqueta =
                              ENTITLEMENT_LABELS[grant.entitlementKey as EntitlementKey] ?? grant.entitlementKey;
                            return (
                              <li key={grant.id} className="flex flex-wrap items-center gap-2 text-sm text-dk-cafe">
                                <span className="font-medium">{etiqueta}</span>
                                <span className="text-xs text-dk-humo">
                                  {grant.revokedAt
                                    ? "revocada"
                                    : vigente
                                      ? `vigente hasta ${shortDate(grant.endsAt)}`
                                      : "vencida"}
                                  {grant.reason ? ` · ${grant.reason}` : ""}
                                </span>
                                {vigente ? <RevokeGrant grantId={grant.id} etiqueta={etiqueta} /> : null}
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <p className="mt-2 text-xs text-dk-humo">Sin entregas manuales de capacidades.</p>
                      )}

                      <div className="mt-4 max-w-md border-t border-dk-linea pt-4">
                        <EntitlementGrantForm initialEmail={cliente.email} autoEmail />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )
          ) : null}
        </CardContent>
      </Card>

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
              <div className="flex items-center gap-2">
                <Sparkles size={16} className="text-dk-oro-tinta" aria-hidden="true" />
                <CardTitle>Entregar una capacidad</CardTitle>
              </div>
              <CardDescription>
                Solo lo que se pide: Academia sin membresía completa, memoria de Cozy, etc. Con
                duración y motivo; la revocación también deja registro.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <EntitlementGrantForm />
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

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader>
            <div className="flex items-center gap-2">
              <MapPin size={16} className="text-dk-oro-tinta" aria-hidden="true" />
              <CardTitle>Lista de espera por ciudad</CardTitle>
            </div>
            <CardDescription>
              Registros reales de la red holística. Una ciudad se activa a las 30 interesadas o con
              anfitriona local.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {conteosEsperas === null ? (
              <p role="status" className="text-sm text-dk-humo">
                Sin lectura de la base todavía (¿falta aplicar el esquema nuevo con
                <code className="rounded bg-dk-arena px-1 py-0.5">prisma db push</code>?). No se
                muestra ninguna cifra que no sea real.
              </p>
            ) : conteosEsperas.length === 0 ? (
              <p className="text-sm text-dk-humo">La lectura es real y aún no hay registros por ciudad.</p>
            ) : (
              <div className="min-w-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Ciudad</TableHead>
                      <TableHead>País</TableHead>
                      <TableHead className="text-right">Interesadas</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {conteosEsperas.map((conteo) => (
                      <TableRow key={conteo.ciudadNorm}>
                        <TableCell className="font-medium">{conteo.ciudad || conteo.ciudadNorm}</TableCell>
                        <TableCell>{conteo.pais || "—"}</TableCell>
                        <TableCell className="text-right">{conteo.total}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <div className="flex items-center gap-2">
              <ScrollText size={16} className="text-dk-oro-tinta" aria-hidden="true" />
              <CardTitle>Registro de auditoría</CardTitle>
            </div>
            <CardDescription>Últimas acciones sensibles: quién, cuándo y por qué.</CardDescription>
          </CardHeader>
          <CardContent>
            {auditoriaReciente.length === 0 ? (
              <p className="text-sm text-dk-humo">
                Todavía no hay movimientos registrados o la tabla de auditoría aún no tiene lectura.
              </p>
            ) : (
              <ul className="space-y-2.5 text-sm">
                {auditoriaReciente.map((item) => (
                  <li key={item.id} className="flex flex-wrap items-baseline gap-x-2 text-dk-cafe">
                    <span className="rounded-full bg-dk-arena px-2 py-0.5 font-mono text-[11px]">
                      {item.action}
                    </span>
                    <span className="text-xs text-dk-humo">
                      {shortDate(item.createdAt)}
                      {item.actorEmail ? ` · ${item.actorEmail}` : ""}
                    </span>
                    {item.reason ? <span className="text-xs text-dk-humo">— {item.reason}</span> : null}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
