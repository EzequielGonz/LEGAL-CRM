import { EsqueletoPagina } from "@/components/ui/esqueleto-pagina";

/** Contactos mientras el servidor arma la lista: título, etapas y filas con la forma real. */
export default function Cargando() {
  return <EsqueletoPagina tarjetas={0} filas={8} />;
}
