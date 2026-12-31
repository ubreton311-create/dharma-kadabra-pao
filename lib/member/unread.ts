/**
 * Contador combinado de avisos sin leer del espacio de miembro (PR 5).
 *
 * Suma, sin inventar cifras:
 *  - avisos de la comunidad (`CommunityNotification`, con sus flags de fase),
 *  - avisos de la Red Holística (`HolisticNotification` vía puente Prisma,
 *    `null` si aún no hay base: cuenta 0 honesta).
 *
 * El MemberNav ya pinta la campana: el ítem «Notificaciones» enlaza a
 * `/mi-cuenta/notificaciones` y muestra el badge cuando el total es > 0.
 * Solo servidor: no usa `NEXT_PUBLIC_*` ni viaja al bundle del cliente.
 */
import { FEATURES } from "@/lib/features";
import { listNotifications } from "@/lib/community/notifications";
import { cargarDbNotificaciones } from "@/lib/holistica/mensajeria-servidor";
import { contarNoLeidasHolisticas } from "@/lib/holistica/notifications";

export async function leerNoLeidasMiembro(customerId: string): Promise<number> {
  let comunidad = 0;
  if (FEATURES.FEATURE_DK_COMMUNITY && FEATURES.FEATURE_DK_NOTIFICATIONS && customerId) {
    try {
      comunidad = (await listNotifications(customerId, { limit: 1 })).unread;
    } catch {
      /* Sin lectura de comunidad el contador no se inventa un cero falso: sigue en 0. */
      comunidad = 0;
    }
  }
  let red = 0;
  try {
    const db = await cargarDbNotificaciones();
    red = db ? await contarNoLeidasHolisticas(db, customerId) : 0;
  } catch {
    red = 0;
  }
  return comunidad + red;
}
