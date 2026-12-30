"use client";

/**
 * Movimiento de la landing · una sola isla, un solo listener.
 *
 * Escribe en la raíz `.rh` dos variables y deja que el CSS haga el resto:
 *  - `--sy`  posición vertical del scroll (para el parallax, CSS puro).
 *  - `--p`   progreso 0–1 de la página (barra dorada superior).
 *
 * Además:
 *  - Reveal: `[data-rv]` recibe `.is-in` al entrar en pantalla. La clase
 *    `.rh-js` se añade al montar, así que **sin JS el contenido es visible**.
 *  - Scroll lateral anclado: `[data-hz]` (sección alta) mueve su
 *    `[data-hz-pista]` con `translateX`. Solo ≥768px y sin reduced-motion; en
 *    móvil el mapa es un carrusel nativo con snap y el scroll vertical nunca
 *    queda atrapado.
 *
 * Solo se animan `transform` y `opacity`. Nada de librerías.
 */
import { useEffect } from "react";

export function ScrollFx() {
  useEffect(() => {
    const raiz = document.querySelector<HTMLElement>(".rh");
    if (!raiz) return undefined;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    /* El anclado horizontal solo en escritorio ancho; en 768px (tablet) el
       carrusel con snap evita que la sección oscura se recorte o quede vacía. */
    const escritorio = window.matchMedia("(min-width: 1024px)");
    const aplicarReduce = () => raiz.classList.toggle("rh-rm", reduce.matches);
    aplicarReduce();
    raiz.classList.add("rh-js");

    /* ------------------------------- reveal ------------------------------- */
    const objetivos = Array.from(raiz.querySelectorAll<HTMLElement>("[data-rv]"));
    let observador: IntersectionObserver | null = null;
    if ("IntersectionObserver" in window) {
      observador = new IntersectionObserver(
        (entradas) => {
          for (const entrada of entradas) {
            if (!entrada.isIntersecting) continue;
            entrada.target.classList.add("is-in");
            observador?.unobserve(entrada.target);
          }
        },
        { threshold: 0.14, rootMargin: "0px 0px -6% 0px" },
      );
      objetivos.forEach((el) => observador?.observe(el));
    } else {
      objetivos.forEach((el) => el.classList.add("is-in"));
    }

    /* --------------------------- scroll + anclado -------------------------- */
    const ancladas = Array.from(raiz.querySelectorAll<HTMLElement>("[data-hz]"));
    const oscuras = Array.from(raiz.querySelectorAll<HTMLElement>("[data-nav-oscura]"));
    const nav = raiz.querySelector<HTMLElement>(".rh-nav");
    let pendiente = false;

    /**
     * Alto de cada sección anclada = viewport + lo que sobresale la pista.
     * Se mide (no se estima) para que el recorrido horizontal coincida con el
     * vertical; `scrollWidth` no cambia con `transform`, así que es estable.
     */
    const medir = () => {
      const anclar = escritorio.matches && !reduce.matches;
      for (const seccion of ancladas) {
        if (!anclar) {
          seccion.style.removeProperty("--alto-hz");
          continue;
        }
        const visor = seccion.querySelector<HTMLElement>("[data-hz-visor]");
        const pista = seccion.querySelector<HTMLElement>("[data-hz-pista]");
        if (!visor || !pista) continue;
        const sobra = Math.max(0, pista.scrollWidth - visor.clientWidth);
        seccion.style.setProperty("--alto-hz", `${Math.round(window.innerHeight + sobra * 1.06)}px`);
      }
    };

    const marcarNav = () => {
      if (!nav) return;
      const alto = nav.offsetHeight || 60;
      const oscuro = oscuras.some((seccion) => {
        const caja = seccion.getBoundingClientRect();
        return caja.top < alto * 0.94 && caja.bottom > alto * 0.1;
      });
      nav.classList.toggle("is-oscuro", oscuro);
    };

    const pintar = () => {
      pendiente = false;
      const y = window.scrollY;
      const recorrido = document.documentElement.scrollHeight - window.innerHeight;
      raiz.style.setProperty("--sy", String(Math.round(y)));
      raiz.style.setProperty("--p", String(recorrido > 0 ? Math.min(1, Math.max(0, y / recorrido)) : 0));

      const anclar = escritorio.matches && !reduce.matches;
      for (const seccion of ancladas) {
        const pista = seccion.querySelector<HTMLElement>("[data-hz-pista]");
        const visor = seccion.querySelector<HTMLElement>("[data-hz-visor]");
        if (!pista || !visor) continue;
        if (!anclar || seccion.dataset.nopin === "1") {
          pista.style.transform = "";
          seccion.style.setProperty("--k", "0");
          continue;
        }
        /* Si un ancestro rompe `position: sticky`, se desactiva el anclado y
           queda el carrusel (evita bloques oscuros vacíos al hacer scroll). */
        const caja = seccion.getBoundingClientRect();
        if (caja.top < -30 && caja.bottom > window.innerHeight + 30) {
          const pegado = seccion.firstElementChild?.getBoundingClientRect().top ?? 0;
          const fallos = Number(seccion.dataset.fallos ?? 0) + (Math.abs(pegado) > 4 ? 1 : 0);
          seccion.dataset.fallos = String(fallos);
          if (fallos > 6) {
            seccion.dataset.nopin = "1";
            seccion.style.removeProperty("--alto-hz");
            pista.style.transform = "";
            continue;
          }
        }
        const arriba = caja.top + y;
        const disponible = Math.max(1, seccion.offsetHeight - window.innerHeight);
        const k = Math.min(1, Math.max(0, (y - arriba) / disponible));
        const sobra = Math.max(0, pista.scrollWidth - visor.clientWidth);
        pista.style.transform = `translate3d(${(-k * sobra).toFixed(1)}px,0,0)`;
        seccion.style.setProperty("--k", k.toFixed(4));
      }

      marcarNav();
    };

    const pedir = () => {
      if (pendiente) return;
      pendiente = true;
      requestAnimationFrame(pintar);
    };

    /** Cambió el número de tarjetas (filtro o búsqueda): remedir y repintar. */
    const rehacer = () => {
      medir();
      pedir();
    };

    const observados: MutationObserver[] = [];
    if ("MutationObserver" in window) {
      for (const seccion of ancladas) {
        const pista = seccion.querySelector<HTMLElement>("[data-hz-pista]");
        if (!pista) continue;
        const observadorPista = new MutationObserver(rehacer);
        observadorPista.observe(pista, { childList: true });
        observados.push(observadorPista);
      }
    }

    window.addEventListener("scroll", pedir, { passive: true });
    window.addEventListener("resize", rehacer);
    reduce.addEventListener("change", aplicarReduce);
    reduce.addEventListener("change", rehacer);
    escritorio.addEventListener("change", rehacer);
    document.fonts?.ready.then(rehacer).catch(() => {});
    medir();
    pintar();

    return () => {
      window.removeEventListener("scroll", pedir);
      window.removeEventListener("resize", rehacer);
      reduce.removeEventListener("change", aplicarReduce);
      reduce.removeEventListener("change", rehacer);
      escritorio.removeEventListener("change", rehacer);
      observador?.disconnect();
      observados.forEach((o) => o.disconnect());
    };
  }, []);

  return <div className="rh-progreso" aria-hidden="true" />;
}
