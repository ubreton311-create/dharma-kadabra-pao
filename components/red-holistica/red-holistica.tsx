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
 * PR 2 añade `casas`/`experiencias`/`datosReales`: con registros PUBLICados el
 * hub muestra cupos y fechas de verdad; sin base conserva las semillas.
 */
import type { CasaPublica, ExperienciaPublica } from "../../lib/holistica/ecosistema";
import type { ProfesionalPublico } from "../../lib/holistica/directorio";
import { ciudadesBase, type Ciudad } from "./landing-data";
import { CasasYExperiencias } from "./casas-experiencias";
import { Constelacion } from "./constelacion";
import { CozyComunidad } from "./cozy-comunidad";
import { UnirseComoCasa } from "./unirse-casa";
import { Faq } from "./faq";
import { Hero } from "./hero";
import { ListaEspera } from "./lista-espera";
import { HerramientasRed } from "./herramientas-red";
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
  /** PR 2: catálogo real leído en el servidor; vacío = semillas honestas. */
  casas?: CasaPublica[];
  experiencias?: ExperienciaPublica[];
  /** `true` solo cuando la lectura de Postgres fue real. */
  datosReales?: boolean;
  /** PR 3: primera lectura real del mazo, pintada en el servidor. */
  mazoInicial?: import("../../lib/holistica/match-servidor").MazoMatch;
  /** PR 4: profesionales y casas APPROVED reales para #profesionales. */
  profesionales?: ProfesionalPublico[];
  conNav?: boolean;
  conFooter?: boolean;
};

export default function RedHolistica({
  ciudades = ciudadesBase,
  conteos,
  casas = [],
  experiencias = [],
  datosReales = false,
  mazoInicial,
  profesionales = [],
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
          <MatchDemo conteos={conteos} mazoInicial={mazoInicial} />
          <MapaExpansion ciudades={ciudades} conteos={conteos} />
          <CasasYExperiencias experiencias={experiencias} datosReales={datosReales} casas={casas} />
          <Circulos />
          <Constelacion
            casas={casas}
            experiencias={experiencias}
            datosReales={datosReales}
            profesionales={profesionales}
          />
          <CozyComunidad />
          <Academia />
          <UnirseComoCasa datosReales={datosReales} profesionales={profesionales} />
          <ListaEspera />
          <HerramientasRed />
          <Faq />
          <Cierre />
        </main>

        {conFooter && <Pie />}
      </div>
    </ProveedorSeleccion>
  );
}
