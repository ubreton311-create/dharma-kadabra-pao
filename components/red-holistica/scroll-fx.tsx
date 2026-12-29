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
 *  - Navbar: recibe `.is-con-sombra` tras los primeros píxeles; su fondo
 *    crema opaco se mantiene legible sobre cualquier sección, oscura o clara.
 *
 * El mapa de ciudades ya no se ancla al scroll vertical: es un carrusel
 * nativo con snap (`mapa.tsx`) y nunca secuestra el scroll de la página.
 * Solo se animan `transform` y `opacity`. Nada de librerías.
 */
import { useEffect } from "react";

export function ScrollFx() {
  useEffect(() => {
    const raiz = document.querySelector<HTMLElement>(".rh");
    if (!raiz) return undefined;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const aplicarReduce = () => raiz.classList.toggle("rh-rm", reduce.matches);
    aplicarReduce();
    raiz.classList.add("rh-js");

    const nav = raiz.querySelector<HTMLElement>(".rh-nav");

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

    /* ------------------------------ scroll -------------------------------- */
    let pendiente = false;

    const pintar = () => {
      pendiente = false;
      const y = window.scrollY;
      const recorrido = document.documentElement.scrollHeight - window.innerHeight;
      raiz.style.setProperty("--sy", String(Math.round(y)));
      raiz.style.setProperty("--p", String(recorrido > 0 ? Math.min(1, Math.max(0, y / recorrido)) : 0));
      nav?.classList.toggle("is-con-sombra", y > 12);
    };

    const pedir = () => {
      if (pendiente) return;
      pendiente = true;
      requestAnimationFrame(pintar);
    };

    window.addEventListener("scroll", pedir, { passive: true });
    window.addEventListener("resize", pedir);
    reduce.addEventListener("change", aplicarReduce);
    reduce.addEventListener("change", pedir);
    pintar();

    return () => {
      window.removeEventListener("scroll", pedir);
      window.removeEventListener("resize", pedir);
      reduce.removeEventListener("change", aplicarReduce);
      reduce.removeEventListener("change", pedir);
      observador?.disconnect();
    };
  }, []);

  return <div className="rh-progreso" aria-hidden="true" />;
}
