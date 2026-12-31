/**
 * POST /api/herramientas/resultados · guarda un resultado ANÓNIMO (PR 7B).
 *
 * Solo se guarda si la persona marca `compartir: true`. Nunca se asocia a una
 * clienta (`customerId` queda nulo): no hay correo, nombre ni texto libre.
 * Sin consentimiento responde 202 sin tocar la base.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "../../../../lib/prisma";
import { HERRAMIENTA_SLUGS } from "../../../../lib/herramientas/catalogo";
import { failure } from "../../../../lib/community/http";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const schema = z
  .object({
    toolSlug: z.enum(HERRAMIENTA_SLUGS),
    compartir: z.boolean(),
    // Solo claves cortas de resultado (intención, emoción o necesidades), nunca texto libre.
    resultado: z.array(z.string().regex(/^[a-z-]{2,30}$/)).min(1).max(8),
  })
  .strict();

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return failure({ status: 400, error: "Resultado no válido.", code: "INVALID_INPUT" });
  }
  if (!parsed.data.compartir) {
    return NextResponse.json({ guardado: false }, { status: 202 });
  }
  try {
    await prisma.toolResult.create({
      data: {
        toolSlug: parsed.data.toolSlug,
        customerId: null,
        payload: { resultado: parsed.data.resultado, version: 1 },
      },
    });
    return NextResponse.json({ guardado: true }, { status: 201 });
  } catch (error) {
    console.error("[herramientas/resultados] No se pudo guardar:", error);
    return failure({ status: 500, error: "No pudimos guardar el resultado.", code: "SAVE_FAILED" });
  }
}
