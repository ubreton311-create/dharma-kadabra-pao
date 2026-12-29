/**
 * Landing «Red holística» · composición (Server Component).
 *
 * Islas cliente: `ScrollFx` (movimiento), `Hero` (ruta, intención y buscador
 * de ciudad), `MapaExpansion` (ciudades por olas), `MatchDemo`, `ListaEspera` y `Faq`.
 * Todo lo demás se renderiza en el servidor.
 *
 * `ciudades` permite pasar cifras reales (`espera`, `circulos`). Sin ellas no
 * se muestra ningún número: mejor una ciudad sin cifra que una cifra inventada.
 */
import { ciudadesBase, type Ciudad } from "./landing-data";
import { Faq } from "./faq";
import { ListaEspera } from "./lista-espera";
import { MatchDemo } from "./match-demo";
import { ScrollFx } from "./scroll-fx";
import { Academia, Cierre, Circulos, CozyIA, Manifiesto, Nav, Pie } from "./secciones";
import { Hero } from "./hero";
import { MapaExpansion } from "./mapa";

export type RedHolisticaProps = {
  /** Ciudades con datos reales; por defecto, las del brief sin cifras. */
  ciudades?: Ciudad[];
  conNav?: boolean;
  conFooter?: boolean;
};

export default function RedHolistica({
  ciudades = ciudadesBase,
  conNav = true,
  conFooter = true,
}: RedHolisticaProps) {
  return (
    <div className="rh">
      <ScrollFx />
      <a className="rh-salto" href="#contenido">
        Saltar al contenido
      </a>

      {conNav && <Nav />}

      <main id="contenido">
        <Hero />
        <Manifiesto />
        <MatchDemo />
        <MapaExpansion ciudades={ciudades} />
        <Circulos />
        <CozyIA />
        <Academia />
        <ListaEspera />
        <Faq />
        <Cierre />
      </main>

      {conFooter && <Pie />}
    </div>
  );
}
