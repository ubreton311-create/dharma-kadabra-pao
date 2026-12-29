/**
 * Landing «Red holística» · composición (Server Component).
 *
 * Islas cliente: `ProveedorSeleccion` (ciudad + intención + filtro), `ScrollFx`
 * (movimiento), `Hero` (buscador, selector y ruta), `MapaExpansion` (olas,
 * filtro, búsqueda y «tu ciudad»), `MatchDemo`, `ListaEspera` y `Faq`.
 *
 * `ciudades` permite pasar cifras reales (`espera`, `circulos`). Sin ellas no
 * se muestra ningún número: mejor una ciudad «En formación» que una cifra
 * inventada.
 */
import { ciudadesBase, type Ciudad } from "./landing-data";
import { Faq } from "./faq";
import { Hero } from "./hero";
import { ListaEspera } from "./lista-espera";
import { MapaExpansion } from "./mapa";
import { MatchDemo } from "./match-demo";
import { ScrollFx } from "./scroll-fx";
import { ProveedorSeleccion } from "./seleccion";
import { Academia, Cierre, Circulos, CozyIA, Manifiesto, Nav, Pie } from "./secciones";

export type RedHolisticaProps = {
  /** Ciudades con datos reales; por defecto, las sembradas sin cifras. */
  ciudades?: Ciudad[];
  /**
   * Conteo real por ciudad (`ciudadNorm` → total) leído de la base.
   * `undefined` = sin lectura (no se muestra ninguna cifra);
   * un mapa vacío = lectura real sin registros todavía.
   */
  conteos?: Record<string, number>;
  conNav?: boolean;
  conFooter?: boolean;
};

export default function RedHolistica({
  ciudades = ciudadesBase,
  conteos,
  conNav = true,
  conFooter = true,
}: RedHolisticaProps) {
  return (
    <ProveedorSeleccion>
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
          <MapaExpansion ciudades={ciudades} conteos={conteos} />
          <Circulos />
          <CozyIA />
          <Academia />
          <ListaEspera />
          <Faq />
          <Cierre />
        </main>

        {conFooter && <Pie />}
      </div>
    </ProveedorSeleccion>
  );
}
