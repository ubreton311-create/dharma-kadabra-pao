/**
 * GET/POST/PATCH /api/holistica/admin · operación del ecosistema.
 *
 * Guardia `authorize("holisticaAdmin", método)`: ADMIN e ENGINEER leen y
 * operan; ningún otro rol (ni CLIENT) entra. `GET` devuelve el panel agregado;
 * `POST`/`PATCH` ejecutan una `AccionAdmin` validada con Zod. No hay DELETE:
 * cancelar, pausar y rechazar solo cambian estado, nunca borran filas.
 */
import { NextResponse } from "next/server";
import {
  accionAdminSchema,
  ejecutarAccionAdmin,
  primeraIncidenciaZod,
} from "../../../../lib/holistica/ecosistema";
import { errorApi, gateHolistica, leerCuerpo, okApi, SIN_CACHE } from "../../../../lib/holistica/http";
import { cargarDbEcosistema, leerPanelHolistico } from "../../../../lib/holistica/servidor";
import { authorize } from "../../../../lib/rbac";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ESTADO_HTTP: Record<string, number> = { NO_ENCONTRADO: 404, NO_VALIDO: 400, ERROR_BD: 503 };

async function guardia(metodo: "GET" | "POST" | "PATCH") {
  const gate = gateHolistica();
  if (gate) return { respuesta: gate };
  const auth = await authorize("holisticaAdmin", metodo);
  if (!auth.ok) return { respuesta: auth.response };
  return { principal: auth.principal };
}

export async function GET() {
  const auth = await guardia("GET");
  if (auth.respuesta) return auth.respuesta;
  const panel = await leerPanelHolistico();
  return NextResponse.json({ ok: true, panel }, { headers: SIN_CACHE });
}

async function operar(request: Request, metodo: "POST" | "PATCH") {
  const auth = await guardia(metodo);
  if (auth.respuesta) return auth.respuesta;
  const cuerpo = await leerCuerpo(request);
  const accion = accionAdminSchema.safeParse(cuerpo);
  if (!accion.success) return errorApi(400, primeraIncidenciaZod(accion.error), "VALIDACION");

  const db = await cargarDbEcosistema();
  if (!db) return errorApi(503, "La base del ecosistema aún no está disponible. Ejecuta `npx prisma db push` y `npm run seed:holistica`.", "SIN_BASE");

  const principal = auth.principal!;
  const resultado = await ejecutarAccionAdmin(db, accion.data, {
    id: principal.id,
    email: principal.email,
    role: principal.role,
  });
  if (!resultado.ok) return errorApi(ESTADO_HTTP[resultado.code] ?? 503, resultado.error, resultado.code);
  return okApi(
    { ok: true, entidad: resultado.entidad, accion: resultado.accion, dato: resultado.dato ?? null },
    resultado.accion === "crear" ? 201 : 200,
  );
}

export async function POST(request: Request) {
  return operar(request, "POST");
}

export async function PATCH(request: Request) {
  return operar(request, "PATCH");
}
