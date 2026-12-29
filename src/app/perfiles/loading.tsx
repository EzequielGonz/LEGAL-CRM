import "@/components/sala/sala.css";

/** Mientras se confirma la sesión: el mismo fondo oscuro de la sala, sin saltos al llegar. */
export default function CargandoPerfiles() {
  return (
    <main className="sv" aria-busy="true">
      <p role="status" className="sr-only">
        Abriendo la sala
      </p>
    </main>
  );
}
