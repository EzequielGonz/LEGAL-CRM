"use client";

import { Boton } from "@/components/premium/boton";
import { useEffect, useRef, useState } from "react";
import { EnlaceAvanzado } from "@/components/nivel/nivel";
import { useRouter } from "next/navigation";
import { SendLimitsFields } from "./send-limits-fields";
import { TemplatePicker } from "@/components/plantillas/template-picker";
import { ChatCampana } from "@/components/campanas/chat-campana";
import type { SlugPerfil } from "@/lib/marca";
import { mensajeDeError } from "@/lib/errores-ui";
import { apagaEntrenamiento, ENTRENAMIENTO } from "@/lib/campanas/entrenamiento";

export function NewCampaignForm({
  channels,
  lines = [],
  redirectBase = "/campanas",
  perfil,
  bases = [],
  roles = [],
  wasender = null,
}: {
  /** 10/11: líneas y plantillas de Wasender del perfil. Con ellas aparece «Método de envío». */
  wasender?: { lineas: { id: string; label: string }[]; plantillas: { id: string; label: string }[]; rotacion?: { plantillas: number; textos: number } } | null;
  channels: { id: string; label: string }[];
  /** 24/10: bases ya cargadas del perfil, para elegir en vez de escribir. */
  bases?: { id: string; nombre: string; filas: number | null }[];
  /** 24/10: roles del bot del perfil (vale solo para esta campaña). */
  roles?: { id: string; nombre: string }[];
  /** Líneas del perfil habilitadas para campañas (bloque 1.4). Se puede asignar después. */
  lines?: { id: string; label: string }[];
  /** Base de la URL a la que navegar después de crear la campaña, seguida
   * de "/<id>". Por defecto "/campanas" (panel de Jurídico); los paneles
   * de otros rubros pasan la suya, por ejemplo "/panel/agencia_0km/campanas". */
  redirectBase?: string;
  /** Perfil de la pantalla: habilita «Preparar con IA» dentro de Campañas. */
  perfil?: SlugPerfil;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const inicio = useRef<HTMLDivElement>(null);
  const formulario = useRef<HTMLFormElement>(null);
  const volver = useRef(false);
  useEffect(() => {
    if (open) formulario.current?.querySelector<HTMLElement>("select:enabled, input:enabled:not([type=hidden])")?.focus();
    else if (volver.current) {
      inicio.current?.querySelector("button")?.focus();
      volver.current = false;
    }
  }, [open]);
  const [iaAbierta, setIaAbierta] = useState(false);
  const [name, setName] = useState("");
  const [channelId, setChannelId] = useState(channels[0]?.id ?? "");
  const [template, setTemplate] = useState("");
  const [lineId, setLineId] = useState(lines.length === 1 ? lines[0].id : "");
  const [metodo, setMetodo] = useState<"meta" | "wasender">("meta");
  const [waLinea, setWaLinea] = useState(wasender?.lineas.length === 1 ? wasender.lineas[0].id : "");
  const [waPlantilla, setWaPlantilla] = useState("rotar");
  const porWasender = metodo === "wasender";
  const [baseId, setBaseId] = useState("");
  const [rolId, setRolId] = useState("");
  const [minDelaySeconds, setMinDelaySeconds] = useState<number>(ENTRENAMIENTO.ritmo.min_send_delay_seconds);
  const [maxDelaySeconds, setMaxDelaySeconds] = useState<number>(ENTRENAMIENTO.ritmo.max_send_delay_seconds);
  const [batchSize, setBatchSize] = useState<number>(ENTRENAMIENTO.ritmo.batch_size);
  const [batchPauseSeconds, setBatchPauseSeconds] = useState<number>(ENTRENAMIENTO.ritmo.batch_pause_seconds);
  const [dailyLimit, setDailyLimit] = useState<number | "">(ENTRENAMIENTO.porDia);
  // 15/11: modo entrenamiento (20 por día durante 7 días, ritmo prudente). Se apaga si se elige un límite mayor.
  const [entrenamiento, setEntrenamiento] = useState(true);
  function usarEntrenamiento(si: boolean) {
    setEntrenamiento(si);
    if (si) {
      setMinDelaySeconds(ENTRENAMIENTO.ritmo.min_send_delay_seconds);
      setMaxDelaySeconds(ENTRENAMIENTO.ritmo.max_send_delay_seconds);
      setBatchSize(ENTRENAMIENTO.ritmo.batch_size);
      setBatchPauseSeconds(ENTRENAMIENTO.ritmo.batch_pause_seconds);
      setDailyLimit(ENTRENAMIENTO.porDia);
    }
  }
  function cambiarLimite(v: number | "") {
    setDailyLimit(v);
    // Mientras se borra para escribir otro número no se apaga: solo un límite mayor que el del entrenamiento.
    if (v !== "" && apagaEntrenamiento(v)) setEntrenamiento(false);
  }
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    if (!channelId) {
      setLoading(false);
      setError(
        "No hay ningún canal de WhatsApp disponible para elegir. Recargá la página e intentá de nuevo."
      );
      return;
    }

    try {
      const res = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          channel_id: channelId,
          template_id: porWasender ? null : template || null,
          min_send_delay_seconds: minDelaySeconds,
          max_send_delay_seconds: maxDelaySeconds,
          batch_size: batchSize,
          batch_pause_seconds: batchPauseSeconds,
          daily_send_limit: dailyLimit === "" ? null : dailyLimit,
          // Sin límite (vacío) es ir por más volumen: el entrenamiento no aplica.
          entrenamiento: entrenamiento && dailyLimit !== "" && !apagaEntrenamiento(dailyLimit),
          line_id: porWasender ? null : lineId || null,
          ...(porWasender ? { proveedor: "wasender", wasender_line_id: waLinea || null, wasender_plantilla_id: waPlantilla === "rotar" ? null : waPlantilla || null, wasender_rotar_inicio: waPlantilla === "rotar" } : {}),
          base_id: baseId || undefined,
          agent_role_id: rolId || null,
        }),
      });
      const data = await res.json().catch(() => ({}));

      // Antes, si esto fallaba (por ejemplo la sesión vencida o algún error del
      // servidor), el formulario se cerraba solo y no avisaba nada — parecía
      // que "no se podían crear más campañas" cuando en realidad no hay ningún
      // límite, solo faltaba mostrar el error.
      if (!res.ok || data.error || !data.campaign) {
        setError(data.error ?? "No se pudo crear la campaña. Probá de nuevo.");
        return;
      }

      setOpen(false);
      router.push(`${redirectBase}/${data.campaign.id}`);
    } catch (e) {
      setError(mensajeDeError(e, "No se pudo crear la campaña. Probá de nuevo."));
    } finally {
      setLoading(false);
    }
  }

  if (!open) {
    return (
      <div ref={inicio}>
        <div className="flex flex-wrap items-center gap-3">
          <Boton variante={iaAbierta ? "secundario" : "primario"} tamano="lg" onClick={() => setOpen(true)} data-atajo-nuevo="" aria-keyshortcuts="Control+Shift+O Meta+Shift+O" title="Atajo: Ctrl+Mayús+O (⌘⇧O en Mac)">
            Preparar una campaña
          </Boton>
          {perfil && !iaAbierta && (
            <Boton tamano="lg" onClick={() => setIaAbierta(true)}>Preparar con IA</Boton>
          )}
        </div>
        {perfil && iaAbierta && (
          <div className="mt-4">
            <ChatCampana slug={perfil} onCerrar={() => setIaAbierta(false)} />
          </div>
        )}
      </div>
    );
  }

  return (
    <form
      ref={formulario}
      data-atajo-nuevo="campo"
      onSubmit={handleSubmit}
      className="mb-6 space-y-3 rounded-xl border border-[var(--e-borde)] bg-[var(--e-superficie)] p-5"
    >
      <p className="text-sm text-[var(--e-texto-2)]">
        Crear una campaña solo la prepara: no envía nada. Los mensajes salen recién cuando la lanzás y lo confirmás.
      </p>
      {/* 17/11: el método va primero y separa todo lo que sigue: con Meta solo se ven líneas y plantillas de Meta; con Wasender, solo las de Wasender. */}
      {wasender && (
        <fieldset>
          <legend className="mb-1 block text-sm font-medium text-[var(--e-texto-2)]">¿Por dónde sale?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {([
              ["meta", "WhatsApp oficial (Meta)", "Líneas y plantillas aprobadas por Meta."],
              ["wasender", "WhatsApp por QR (Wasender)", "Líneas conectadas por QR y sus plantillas propias."],
            ] as const).map(([valor, titulo, ayuda]) => (
              <label
                key={valor}
                className={`flex cursor-pointer gap-2 rounded-lg border px-3 py-2 text-sm ${metodo === valor ? "border-[var(--e-aro-fuerte)] bg-[var(--e-oro-suave)] [box-shadow:inset_0_0_0_1px_var(--e-aro-fuerte)]" : "border-[var(--e-control)]"}`}
              >
                <input type="radio" name="campana-metodo" value={valor} checked={metodo === valor} onChange={() => setMetodo(valor)} className="mt-1" />
                <span>
                  <span className="block font-semibold text-[var(--e-texto)]">{titulo}</span>
                  <span className="block text-xs text-[var(--e-texto-2)]">{ayuda}</span>
                </span>
              </label>
            ))}
          </div>
          <p className="mt-1 text-xs text-[var(--e-texto-2)]">Se puede cambiar después desde la campaña, mientras no esté en curso.</p>
        </fieldset>
      )}
      {bases.length > 0 && (
        <div>
          <label htmlFor="campana-base" className="mb-1 block text-sm font-medium text-[var(--e-texto-2)]">Base</label>
          <select
            id="campana-base"
            value={baseId}
            onChange={(e) => {
              const id = e.target.value;
              setBaseId(id);
              const b = bases.find((x) => x.id === id);
              if (b && !name.trim()) setName(b.nombre);
            }}
            className="w-full rounded-lg border border-[var(--e-control)] px-3 py-2 text-sm outline-none focus-gold"
          >
            <option value="">Elegir después (o cargar un archivo nuevo en la campaña)</option>
            {bases.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nombre}
                {b.filas != null ? ` · ${b.filas} filas` : ""}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-[var(--e-texto-2)]">
            Sus contactos entran como pendientes (sin detenidos ni ya contactados). No se envía nada hasta que la lances.
          </p>
        </div>
      )}
      <div>
        <label htmlFor="campana-nombre" className="mb-1 block text-sm font-medium text-[var(--e-texto-2)]">Nombre</label>
        <input
          id="campana-nombre"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full rounded-lg border border-[var(--e-control)] px-3 py-2 text-sm outline-none focus-gold"
          placeholder="Ej: Base clientes 2024 - Accidentes laborales"
        />
      </div>
      {/* Con un solo canal no hace falta elegir: se ve en Avanzado. */}
      <div className={channels.length > 1 ? "" : "solo-avanzado"}>
        <label htmlFor="campana-canal" className="mb-1 block text-sm font-medium text-[var(--e-texto-2)]">Canal (WhatsApp)</label>
        <select
          id="campana-canal"
          value={channelId}
          onChange={(e) => setChannelId(e.target.value)}
          className="w-full rounded-lg border border-[var(--e-control)] px-3 py-2 text-sm outline-none focus-gold"
        >
          {channels.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
      {porWasender && wasender ? (
        <>
          <div>
            <label htmlFor="campana-wa-linea" className="mb-1 block text-sm font-medium text-[var(--e-texto-2)]">Línea de Wasender que envía</label>
            <select
              id="campana-wa-linea"
              value={waLinea}
              onChange={(e) => setWaLinea(e.target.value)}
              className="w-full rounded-lg border border-[var(--e-control)] px-3 py-2 text-sm outline-none focus-gold"
            >
              <option value="">Asignar después</option>
              {wasender.lineas.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-[var(--e-texto-2)]">Líneas de la sección Wasender. Tiene que estar conectada y con «Envía mensajes» prendido para lanzarla.</p>
          </div>
          <div>
            <label htmlFor="campana-wa-plantilla" className="mb-1 block text-sm font-medium text-[var(--e-texto-2)]">Plantilla (Wasender)</label>
            <select
              id="campana-wa-plantilla"
              value={waPlantilla}
              onChange={(e) => setWaPlantilla(e.target.value)}
              className="w-full rounded-lg border border-[var(--e-control)] px-3 py-2 text-sm outline-none focus-gold"
            >
              <option value="rotar">
                {wasender.rotacion?.plantillas
                  ? `Al azar entre las ${wasender.rotacion.plantillas} plantillas de inicio (${wasender.rotacion.textos} textos distintos) · recomendado`
                  : "Al azar entre las plantillas de inicio del perfil · recomendado"}
              </option>
              {wasender.plantillas.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-[var(--e-texto-2)]">«Al azar» es el modo normal: cada persona recibe una plantilla de inicio y una variante elegidas al azar, sin repetir las últimas de la línea, con el ritmo del día. Elegí una plantilla fija solo si querés probar un texto puntual.</p>
          </div>
        </>
      ) : (
      <>
      <div>
        <label htmlFor="campana-linea" className="mb-1 block text-sm font-medium text-[var(--e-texto-2)]">Línea de Meta que envía</label>
        <select
          id="campana-linea"
          value={lineId}
          onChange={(e) => {
            setLineId(e.target.value);
            setTemplate("");
          }}
          className="w-full rounded-lg border border-[var(--e-control)] px-3 py-2 text-sm outline-none focus-gold"
        >
          <option value="">Asignar después</option>
          {lines.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-[var(--e-texto-2)]">
          Sin línea asignada la campaña queda en borrador y no se puede lanzar. Las líneas se cargan en Configuración.
        </p>
      </div>
      <div>
        <p className="mb-1 block text-sm font-medium text-[var(--e-texto-2)]">Plantilla (catálogo de la línea)</p>
        <TemplatePicker lineId={lineId || null} value={template} onChange={setTemplate} ariaLabel="Plantilla (catálogo de la línea)" perfil={perfil} />
        <p className="mt-1 text-xs text-[var(--e-texto-2)]">
          Solo plantillas aprobadas según Meta y asignadas a la línea para campañas. Se puede elegir después.
        </p>
      </div>
      </>
      )}
      <div>
        <label htmlFor="campana-rol" className="mb-1 block text-sm font-medium text-[var(--e-texto-2)]">Rol del bot en esta campaña</label>
        <select
          id="campana-rol"
          value={rolId}
          onChange={(e) => setRolId(e.target.value)}
          className="w-full rounded-lg border border-[var(--e-control)] px-3 py-2 text-sm outline-none focus-gold"
        >
          <option value="">Sin rol propio (usa el de la base o el bot del perfil)</option>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.nombre}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-[var(--e-texto-2)]">Vale solo para esta campaña. Se puede cambiar o editar después desde la campaña.</p>
      </div>

      <div className="rounded-lg border border-[var(--e-borde)] bg-[var(--e-superficie)] px-3 py-3">
        <button
          type="button"
          aria-pressed={entrenamiento}
          onClick={() => usarEntrenamiento(!entrenamiento)}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold ${entrenamiento ? "border-[var(--e-ok)] bg-[var(--e-superficie)] text-[var(--e-ok)]" : "border-[var(--e-control)] text-[var(--e-texto-2)] hover:bg-[var(--e-superficie-2)]"}`}
        >
          <span aria-hidden="true">{entrenamiento ? "✓" : "○"}</span> Modo entrenamiento
        </button>
        <p className="mt-2 text-sm text-[var(--e-texto-2)]">
          {entrenamiento
            ? `Sale de a ${ENTRENAMIENTO.porDia} por día durante ${ENTRENAMIENTO.dias} días, con esperas largas y lotes de ${ENTRENAMIENTO.ritmo.batch_size}. Al día ${ENTRENAMIENTO.dias} te pedimos el resultado para decidir si subir. Nada se sube solo.`
            : "Sin entrenamiento: el límite y el ritmo son los que elijas abajo. Podés ir por más volumen cuando quieras."}
        </p>
      </div>
      <p className="solo-simple rounded-lg bg-[var(--e-superficie-2)] px-3 py-2 text-sm text-[var(--e-texto-2)]">
        Ritmo de envío: {entrenamiento ? "el de entrenamiento" : "el recomendado (de a 10 mensajes, con esperas variables y pausas, para cuidar el número)"}.{" "}
        <EnlaceAvanzado href="#campana-ritmo" className="tactil inline-flex items-center font-medium underline underline-offset-2">
          Personalizar
        </EnlaceAvanzado>
      </p>
      <div id="campana-ritmo" tabIndex={-1} className="solo-avanzado">
      <SendLimitsFields
        idPrefix="campana-envio"
        minDelaySeconds={minDelaySeconds}
        onMinDelayChange={setMinDelaySeconds}
        maxDelaySeconds={maxDelaySeconds}
        onMaxDelayChange={setMaxDelaySeconds}
        batchSize={batchSize}
        onBatchSizeChange={setBatchSize}
        batchPauseSeconds={batchPauseSeconds}
        onBatchPauseSecondsChange={setBatchPauseSeconds}
        dailyLimit={dailyLimit}
        onDailyLimitChange={cambiarLimite}
      />
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-[var(--e-error)] bg-[var(--e-superficie)] px-3 py-2 text-sm font-medium text-[var(--e-texto)]">{error}</p>
      )}

      <div className="flex flex-wrap gap-2">
        <Boton tipo="submit" variante="primario" cargando={loading}>
          {loading ? "Creando…" : "Crear campaña (no envía nada)"}
        </Boton>
        <Boton variante="fantasma" deshabilitado={loading} onClick={() => { volver.current = true; setOpen(false); }}>Cancelar</Boton>
      </div>
    </form>
  );
}
