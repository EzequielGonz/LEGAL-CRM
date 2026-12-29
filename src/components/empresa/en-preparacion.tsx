import { Boton } from "@/components/premium";
import { DESTINO_INICIO } from "@/lib/inicio/politica";

const PARTES = [
  {
    id: "va-a-ser",
    titulo: "Qué va a ser",
    puntos: [
      "Un negocio aparte, con los mismos rubros y tu base, que hace solo todo el camino: del primer contacto al dinero en la cuenta.",
      "No comparte tus redes ni toca tu trabajo de todos los días.",
      "Te sirve para comparar sus resultados con los tuyos.",
    ],
  },
  {
    id: "existe-hoy",
    titulo: "Qué existe hoy",
    puntos: [
      "Este espacio, solo para leer.",
      "El Panel, donde captar, vender y derivar sigue en tus manos.",
      "La Oficina de agentes, que ayuda a mantener y mejorar el Panel. Es otra cosa: no es esta empresa.",
    ],
  },
  {
    id: "falta",
    titulo: "Qué falta",
    puntos: [
      "Que definas con qué rubro empieza, cuánto puede gastar, cuánto puede perder y con qué reglas comerciales.",
      "Marcas, redes, líneas y cuentas propias, separadas de las tuyas.",
      "Sus propios topes y frenos, y una prueba completa sin clientes reales.",
    ],
  },
] as const;

/** «Empresa autónoma», en preparación (24/12). Texto fijo: no lee datos, no tiene acciones y no enciende nada. */
export function EmpresaEnPreparacion() {
  return (
    <main id="contenido" className="relative w-full max-w-5xl">
      <header className="max-w-2xl">
        <p className="inline-flex min-h-8 items-center rounded-full border border-[var(--e-aviso)] px-3 text-sm font-medium text-[var(--e-aviso)]">
          En preparación
        </p>
        <h1 className="mt-4 text-[length:var(--t-2xl)] font-semibold leading-tight text-[var(--e-texto)]">Empresa autónoma</h1>
        <p className="mt-2 text-base text-[var(--e-texto-2)]">
          Todavía no funciona. Acá vas a poder seguir cómo se arma. Entrar no enciende nada: esta página es solo para leer.
        </p>
      </header>

      <div className="mt-8 grid gap-4 lg:grid-cols-3">
        {PARTES.map((parte) => (
          <section
            key={parte.id}
            aria-labelledby={parte.id}
            className="rounded-xl border border-[var(--e-borde)] bg-[var(--e-superficie)] p-6 [box-shadow:var(--e-sombra)]"
          >
            <h2 id={parte.id} className="text-lg font-semibold text-[var(--e-texto)]">{parte.titulo}</h2>
            <ul className="mt-4 list-disc space-y-3 pl-4 text-sm text-[var(--e-texto-2)] marker:text-[var(--e-control)]">
              {parte.puntos.map((punto) => <li key={punto}>{punto}</li>)}
            </ul>
          </section>
        ))}
      </div>

      <nav aria-label="Salir de Empresa autónoma" className="mt-8 flex flex-wrap gap-3">
        <Boton href={DESTINO_INICIO} prefetch={false} variante="primario">Volver al Panel</Boton>
        <Boton href="/oficina" prefetch={false}>Ir a la Oficina de agentes</Boton>
      </nav>
    </main>
  );
}
