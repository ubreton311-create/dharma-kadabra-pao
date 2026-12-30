/**
 * POST /api/holistica/solicitudes-casa · solicitud real de casa/profesional.
 *
 * Persiste en `HouseProfessionalApplication` y deja la fila de compatibilidad
 * en `CommunityWaitlist` (`source: red-holistica-casa`). Sin base todavía,
 * conserva el comportamiento honesto de PR 1: 202 con
 * `almacenamiento: "temporal"` usando la memoria de vista previa.
 */
import { primeraIncidenciaZod, registrarSolicitudCasa, solicitudCasaSchema } from "../../../../lib/holistica/ecosistema";
import { errorApi, gateHolistica, leerCuerpo, okApi } from "../../../../lib/holistica/http";
import { cargarDbEcosistema } from "../../../../lib/holistica/servidor";
import { registrarSolicitud, solicitudSchema } from "../../../../lib/holistica/solicitudes";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const gate = gateHolistica();
  if (gate) return gate;

  const cuerpo = await leerCuerpo(request);
  const datos = solicitudCasaSchema.safeParse(cuerpo);
  if (!datos.success) return errorApi(400, primeraIncidenciaZod(datos.error), "VALIDACION");
  if (datos.data.web.trim() !== "") return okApi({ ok: true, almacenamiento: "descartado" }, 202);

  const db = await cargarDbEcosistema();
  if (!db) {
    const legado = solicitudSchema.safeParse({
      tipo: "casa-profesional",
      nombre: datos.data.nombre,
      correo: datos.data.correo,
      ciudad: datos.data.ciudad,
      estado: datos.data.estado,
      pais: datos.data.pais,
      zona: datos.data.zona,
      perfil: datos.data.perfil,
      descripcion: datos.data.descripcion,
      consentimiento: true,
      origen: "red-holistica",
      web: "",
    });
    if (!legado.success) return errorApi(400, primeraIncidenciaZod(legado.error), "VALIDACION");
    const temporal = await registrarSolicitud(legado.data, { db: null, permitirTemporal: true });
    if (!temporal.ok) return errorApi(503, temporal.error, temporal.code);
    return okApi(
      { ok: true, almacenamiento: "temporal", estado: "temporal", mensaje: "Recibimos tu propuesta en esta vista previa (almacenamiento temporal)." },
      202,
    );
  }

  const resultado = await registrarSolicitudCasa(db, datos.data);
  if (!resultado.ok) return errorApi(503, resultado.error, resultado.code);
  return okApi(
    {
      ok: true,
      duplicado: resultado.estado === "duplicado",
      id: resultado.id,
      almacenamiento: "base-de-datos",
      compatibleWaitlist: resultado.compatibleWaitlist,
      mensaje: resultado.estado === "duplicado"
        ? "Ya recibimos una propuesta pendiente con este correo."
        : "Recibimos tu propuesta. La revisaremos y te escribiremos.",
    },
    resultado.estado === "duplicado" ? 200 : 201,
  );
}
