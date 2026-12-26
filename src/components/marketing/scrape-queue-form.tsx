"use client";

import { useState, useId } from "react";
import { useRouter } from "next/navigation";
import { cantidad as cuantas } from "@/lib/textos/pantalla";
import { pedirConfirmacion } from "@/components/ui/dialogo-confirmar";

// Ciudades principales de Argentina (capitales provinciales y grandes centros urbanos).
const CIUDADES_ARGENTINA = [
  "Ciudad Autónoma de Buenos Aires",
  "La Plata",
  "Mar del Plata",
  "Bahía Blanca",
  "Quilmes",
  "Lomas de Zamora",
  "Lanús",
  "San Isidro",
  "Vicente López",
  "Tigre",
  "Morón",
  "La Matanza",
  "Pilar",
  "Córdoba",
  "Villa Carlos Paz",
  "Río Cuarto",
  "Rosario",
  "Santa Fe",
  "Rafaela",
  "Mendoza",
  "San Juan",
  "San Luis",
  "Tucumán",
  "Salta",
  "San Salvador de Jujuy",
  "Santiago del Estero",
  "Catamarca",
  "La Rioja",
  "Corrientes",
  "Resistencia",
  "Posadas",
  "Formosa",
  "Paraná",
  "Neuquén",
  "Bariloche",
  "Santa Rosa La Pampa",
  "Viedma",
  "Trelew",
  "Comodoro Rivadavia",
  "Río Gallegos",
  "Ushuaia",
];

/** Carga muchas búsquedas de Google Maps de una vez (una por ciudad) para el barrido nacional. */
export function ScrapeQueueForm({ hayPendientes = false }: { hayPendientes?: boolean }) {
  const router = useRouter();
  // 15/11: cada etiqueta queda asociada a su campo.
  const idCampos = useId();
  const [open, setOpen] = useState(false);
  const [rubro, setRubro] = useState("");
  const [cantidad, setCantidad] = useState(40);
  const [zonasText, setZonasText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [okMessage, setOkMessage] = useState<string | null>(null);

  const zonas = Array.from(new Set(zonasText.split("\n").map((z) => z.trim()).filter(Boolean)));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setOkMessage(null);
    const res = await fetch("/api/marketing/scraping/queue", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rubro, zonas, cantidad }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok || data.error) {
      setError(data.error ?? "No se pudo cargar la cola.");
      return;
    }
    setOkMessage(`Listo: ${data.encoladas} búsquedas en cola. Se van corriendo solas, una por vez.`);
    setZonasText("");
    router.refresh();
  }

  // 25/12: lo que está en cola ocupa el tope del día; así se libera sin esperar a que corra.
  async function cancelarPendientes() {
    if (!(await pedirConfirmacion({ titulo: "¿Cancelar las búsquedas en cola?", texto: "Las que ya están corriendo siguen.", confirmar: "Cancelar búsquedas" }))) return;
    setLoading(true);
    setError(null);
    setOkMessage(null);
    try {
      const res = await fetch("/api/marketing/scraping/queue", { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error ?? "No se pudieron cancelar.");
      else {
        setOkMessage(`Canceladas: ${cuantas(data.canceladas ?? 0, "búsqueda")}.`);
        router.refresh();
      }
    } catch {
      setError("Sin conexión: no se canceló nada.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mb-6 rounded-xl border border-slate-200 bg-white p-4">
      <button type="button" onClick={() => setOpen(!open)} className="text-sm font-semibold text-slate-800">
        {open ? "▾" : "▸"} Barrido masivo (varias ciudades a la vez)
      </button>
      {open && (
        <form onSubmit={handleSubmit} className="mt-3 space-y-3">
          <p className="text-xs text-slate-500">
            Cargá un rubro y una lista de ciudades: se crea una búsqueda por ciudad y el sistema las corre solas, de a una,
            analizando los negocios a medida que entran. Cada búsqueda consume créditos de tu cuenta de Outscraper y entra en el mismo tope diario de Extraer negocios.
          </p>
          <div className="flex flex-wrap gap-3">
            <div>
              <label htmlFor={`${idCampos}-1`} className="mb-1 block text-xs font-medium text-slate-500">Rubro</label>
              <input id={`${idCampos}-1`}
                value={rubro}
                onChange={(e) => setRubro(e.target.value)}
                placeholder="Ej: peluquerías"
                required
                className="w-64 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus-gold"
              />
            </div>
            <div>
              <label htmlFor={`${idCampos}-2`} className="mb-1 block text-xs font-medium text-slate-500">Negocios por ciudad (máx. 60)</label>
              <input id={`${idCampos}-2`}
                type="number"
                min={1}
                max={60}
                value={cantidad}
                onChange={(e) => setCantidad(Number(e.target.value))}
                className="w-28 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus-gold"
              />
            </div>
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor={`${idCampos}-3`} className="text-xs font-medium text-slate-500">Ciudades (una por línea)</label>
              <button
                type="button"
                onClick={() => setZonasText(CIUDADES_ARGENTINA.join("\n"))}
                className="text-xs text-blue-600 hover:underline"
              >
                Cargar las {CIUDADES_ARGENTINA.length} ciudades principales de Argentina
              </button>
            </div>
            <textarea id={`${idCampos}-3`}
              value={zonasText}
              onChange={(e) => setZonasText(e.target.value)}
              rows={6}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus-gold"
            />
          </div>
          <div className="flex items-center gap-3">
            <button type="submit" disabled={loading || zonas.length === 0 || !rubro.trim()} className="btn-gold">
              {loading ? "Cargando…" : `Poner en cola ${cuantas(zonas.length, "búsqueda")}`}
            </button>
            {zonas.length > 0 && (
              <span className="text-xs text-slate-400">Hasta {zonas.length * cantidad} negocios en total</span>
            )}
            {hayPendientes && (
              <button type="button" onClick={cancelarPendientes} disabled={loading} className="tactil rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 disabled:opacity-60">
                Cancelar las que están en cola
              </button>
            )}
          </div>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          {okMessage && <p className="text-sm text-green-700">{okMessage}</p>}
        </form>
      )}
    </div>
  );
}
