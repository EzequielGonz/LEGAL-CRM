import { EsqueletoPagina } from "@/components/ui/esqueleto-pagina";

/** Mientras se confirma la sesión y se leen los perfiles: la forma de la pantalla, sin saltos al llegar. */
export default function CargandoPerfiles() {
  return (
    <div className="escena-oscura sala-perfil flex min-h-screen items-start justify-center px-4 py-8 sm:px-6 sm:py-12">
      <div className="w-full max-w-6xl">
        <EsqueletoPagina tarjetas={0} filas={3} />
      </div>
    </div>
  );
}
