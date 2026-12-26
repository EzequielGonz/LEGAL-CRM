import { EsqueletoPagina } from "@/components/ui/esqueleto-pagina";

// 11/12 (revisión Emil #5): Chats carga con un esqueleto de su misma forma (filtros y fichas).
export default function Cargando() {
  return <EsqueletoPagina forma="fichas" />;
}
