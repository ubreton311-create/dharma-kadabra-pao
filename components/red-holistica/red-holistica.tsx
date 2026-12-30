/**
 * Landing «Red holística» · composición (Server Component).
 *
 * Islas cliente: `ProveedorSeleccion` (ciudad + intención + filtro), `ScrollFx`
 * (movimiento), `Hero` (buscador, selector y ruta dorada), `MatchDemo` (mazo
 * swipeable con compatibilidad e intención privada), `MapaExpansion` (olas,
 * filtro, búsqueda y «tu ciudad»), `CasasYExperiencias` (formatos semilla y
 * solicitud manual sin cobro), `Constelacion` (prácticas y necesidades),
 * `CozyComunidad` (cargas, Cozy, círculos y encuentros), `UnirseComoCasa`
 * (propuestas de casa/profesional), `ListaEspera` y `Faq`.
 *
 * `ciudades` y `conteos` permiten pasar cifras reales. Sin ellas no se muestra
 * ningún número: mejor una ciudad «En formación» que una cifra inventada.
 */
import { ciudadesBase, type Ciudad } from "./landing-data";
import { CasasYExperiencias } from "./casas-experiencias";
import { Constelacion } from "./constelacion";
import { CozyComunidad } from "./cozy-comunidad";
import { UnirseComoCasa } from "./unirse-casa";
import { Faq } from "./faq";
import { Hero } from "./hero";
import { ListaEspera } from "./lista-espera";
import { MapaExpansion } from "./mapa";
import { MatchDemo } from "./match-demo";
import { ScrollFx } from "./scroll-fx";
import { ProveedorSeleccion } from "./seleccion";
import { Academia, Cierre, Circulos, Manifiesto, Nav, Pie } from "./secciones";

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
          <MatchDemo conteos={conteos} />
          <MapaExpansion ciudades={ciudades} conteos={conteos} />
          <CasasYExperiencias />
          <Circulos />
          <Constelacion />
          <CozyComunidad />
          <Academia />
          <UnirseComoCasa />
          <ListaEspera />
          <Faq />
          <Cierre />
        </main>

        {conFooter && <Pie />}
      </div>
    </ProveedorSeleccion>
  );
}
