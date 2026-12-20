"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { mensajeDeError } from "@/lib/errores-ui";
import { TemplatePicker } from "@/components/plantillas/template-picker";
import { fechaHoraAR } from "@/lib/fecha-ar";

// Los domingos no se envía (pregunta 39): el horario general es de lunes a sábado de 8 a 21.
const DAYS = [
  { n: 1, label: "Lun" },
  { n: 2, label: "Mar" },
  { n: 3, label: "Mié" },
  { n: 4, label: "Jue" },
  { n: 5, label: "Vie" },
  { n: 6, label: "Sáb" },
];

/** Línea asignada, días de ejecución y plantilla del catálogo de una campaña (bloque 1.8). */
export function CampaignSetup({
  campaignId,
  lines,
  lineId,
  runDays,
  archivedAt,
  templateId,
  legacyTemplateName,
  running,
  dailyLimit = null,
  wasender = null,
  proveedor = wasender ? "wasender" : "meta",
  perfil,
}: {
  /** 06/12: perfil de la campaña; el selector de plantillas lo manda al servidor. */
  perfil?: string;
  /** 17/11: método de envío actual; se puede cambiar mientras la campaña no esté en curso. */
  proveedor?: "meta" | "wasender";
  /** 10/11: campaña por Wasender: línea y plantilla propias en lugar de las de Meta. */
  wasender?: {
    lineas: { id: string; label: string }[];
    plantillas: { id: string; label: string }[];
    lineaId: string | null;
    plantillaId: string | null;
    /** 13/11: la campaña rota entre las plantillas de inicio del perfil. */
    rotar?: boolean;
    rotacion?: { plantillas: number; textos: number };
  } | null;
  campaignId: string;
  lines: { id: string; label: string; ok: boolean; motivo?: string | null; daily_limit: number | null }[];
  lineId: string | null;
  runDays: number[] | null;
  archivedAt: string | null;
  templateId: string | null;
  /** nombre escrito antes, sin confirmar en Meta (solo referencia) */
  legacyTemplateName: string | null;
  /** en curso: la plantilla no se cambia hasta pausarla */
  running: boolean;
  /** 20/10: límite diario de envíos de la campaña (editable también en curso). */
  dailyLimit?: number | null;
}) {
  const router = useRouter();
  const [line, setLine] = useState(lineId ?? "");
  const [days, setDays] = useState<number[]>((runDays ?? []).filter((d) => d >= 1 && d <= 6));
  const [tpl, setTpl] = useState(templateId ?? "");
  const [limite, setLimite] = useState(dailyLimit ? String(dailyLimit) : "");
  const [waLinea, setWaLinea] = useState(wasender?.lineaId ?? "");
  const [waPlantilla, setWaPlantilla] = useState(wasender?.rotar || !wasender?.plantillaId ? "rotar" : wasender.plantillaId);
  const [metodo, setMetodo] = useState<"meta" | "wasender">(proveedor);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const porWa = metodo === "wasender" ? wasender : null;

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      const payload: Record<string, unknown> = porWa
        ? { wasender_line_id: waLinea || null, run_days: days, daily_send_limit: limite.trim() === "" ? null : Number(limite) }
        : { line_id: line || null, run_days: days, daily_send_limit: limite.trim() === "" ? null : Number(limite) };
      if (metodo !== proveedor) payload.proveedor = metodo;
      if (porWa) {
        const antes = porWa.rotar || !porWa.plantillaId ? "rotar" : porWa.plantillaId;
        if (!running && waPlantilla !== antes) {
          payload.wasender_rotar_inicio = waPlantilla === "rotar";
          payload.wasender_plantilla_id = waPlantilla === "rotar" ? null : waPlantilla || null;
        }
      } else if (!running && (tpl || null) !== (templateId ?? null)) payload.template_id = tpl || null;
      const res = await fetch(`/api/campaigns/${campaignId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, perfil }),
      });
      const data = await res.json().catch(() => ({}));
      setMsg(res.ok ? { ok: true, text: "Guardado." } : { ok: false, text: data.error ?? "No se pudo guardar." });
      if (res.ok) router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: mensajeDeError(e, "No se pudo guardar. Probá de nuevo.") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-[var(--e-borde)] bg-[var(--e-superficie)] p-4">
      {archivedAt && (
        <p className="mb-3 rounded-lg bg-[var(--e-superficie-3)] p-2 text-xs text-[var(--e-texto-2)]">
          Campaña archivada el {fechaHoraAR(archivedAt)}. Se conserva todo; para lanzarla primero hay que recuperarla.
        </p>
      )}
      <div className="flex flex-wrap items-end gap-4">
        {wasender && (
          <label className="text-xs font-medium text-[var(--e-texto-2)]">
            Método de envío
            <select
              value={metodo}
              disabled={running}
              onChange={(e) => setMetodo(e.target.value === "wasender" ? "wasender" : "meta")}
              className="mt-1 block w-56 rounded-lg border border-[var(--e-control)] px-3 py-2 text-sm outline-none focus-gold disabled:opacity-60"
            >
              <option value="meta">Meta (API oficial)</option>
              <option value="wasender">Wasender (QR)</option>
            </select>
            <span className="mt-1 block font-normal text-[var(--e-texto-3)]">
              {running ? "Pausá la campaña para cambiarlo." : metodo !== proveedor ? "Se aplica al guardar. Los destinatarios no cambian." : "Los destinatarios no cambian al pasar de uno a otro."}
            </span>
          </label>
        )}
        {porWa ? (
          <label className="text-xs font-medium text-[var(--e-texto-2)]">
            Línea que envía (Wasender)
            <select
              value={waLinea}
              onChange={(e) => setWaLinea(e.target.value)}
              className="mt-1 block w-64 rounded-lg border border-[var(--e-control)] px-3 py-2 text-sm outline-none focus-gold"
            >
              <option value="">Sin asignar</option>
              {porWa.lineas.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
        ) : (
        <label className="text-xs font-medium text-[var(--e-texto-2)]">
          Línea que envía
          <select
            value={line}
            onChange={(e) => {
              setLine(e.target.value);
              setTpl("");
            }}
            className="mt-1 block w-64 rounded-lg border border-[var(--e-control)] px-3 py-2 text-sm outline-none focus-gold"
          >
            <option value="">Sin asignar</option>
            {lines.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
                {l.ok ? "" : ` (${l.motivo ?? "faltan credenciales"})`}
                {l.daily_limit ? ` · ${l.daily_limit}/día` : ""}
              </option>
            ))}
          </select>
        </label>
        )}
        <div className="text-xs font-medium text-[var(--e-texto-2)]">
          Días de ejecución
          <div className="mt-1 flex gap-1">
            {DAYS.map((d) => {
              const on = days.includes(d.n);
              return (
                <button
                  key={d.n}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setDays(on ? days.filter((x) => x !== d.n) : [...days, d.n].sort())}
                  className={`min-h-[44px] min-w-[44px] rounded-lg border px-2 py-1.5 text-xs ${on ? "border-[var(--e-aro-fuerte)] bg-[var(--e-oro)] font-semibold text-[var(--e-tinta-oro)]" : "border-[var(--e-control)] text-[var(--e-texto-2)]"}`}
                >
                  {d.label}
                </button>
              );
            })}
          </div>
          <p className="mt-1 font-normal text-[var(--e-texto-3)]">
            {days.length === 0 ? "Sin selección = de lunes a sábado" : ""} Los domingos no se envía; horario de 8 a 21.
          </p>
        </div>
        <div className="w-72 text-xs font-medium text-[var(--e-texto-2)]">
          {porWa ? "Plantilla (Wasender)" : "Plantilla (catálogo de la línea)"}
          <div className="mt-1 font-normal">
            {running ? (
              <p className="text-[var(--e-texto-2)]">Pausá la campaña para cambiar la plantilla.</p>
            ) : porWa ? (
              <select
                value={waPlantilla}
                onChange={(e) => setWaPlantilla(e.target.value)}
                aria-label="Plantilla (Wasender)"
                className="block w-full rounded-lg border border-[var(--e-control)] px-3 py-2 text-sm outline-none focus-gold"
              >
                <option value="rotar">
                  Al azar entre las {porWa.rotacion?.plantillas ?? 0} plantillas de inicio ({porWa.rotacion?.textos ?? 0} textos)
                </option>
                {porWa.plantillas.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            ) : running ? (
              <p className="text-[var(--e-texto-2)]">Pausá la campaña para cambiar la plantilla.</p>
            ) : (
              <TemplatePicker lineId={line || null} value={tpl} onChange={setTpl} perfil={perfil} />
            )}
          </div>
          {!templateId && legacyTemplateName && (
            <p className="mt-1 font-normal text-[var(--e-texto)]">
              Escrita antes: «{legacyTemplateName}». No cuenta como aprobada hasta elegirla del catálogo.
            </p>
          )}
        </div>
        <label className="text-xs font-medium text-[var(--e-texto-2)]">
          Máximo de mensajes por día
          <input
            type="number"
            min={1}
            max={1000}
            inputMode="numeric"
            value={limite}
            onChange={(e) => setLimite(e.target.value.replace(/[^0-9]/g, ""))}
            placeholder="Sin límite propio"
            className="mt-1 block w-40 rounded-lg border border-[var(--e-control)] px-3 py-2 text-sm outline-none focus-gold"
          />
          <span className="mt-1 block font-normal text-[var(--e-texto-3)]">Se puede cambiar aunque esté en curso.</span>
        </label>
        <button type="button" onClick={save} disabled={busy} className="rounded-lg border border-[var(--e-control)] px-3 py-2 text-sm font-medium text-[var(--e-texto-2)] hover:bg-[var(--e-superficie-2)]">
          {busy ? "Guardando..." : "Guardar"}
        </button>
        {msg && <span role={msg.ok ? "status" : "alert"} className={`text-xs ${msg.ok ? "text-[var(--e-ok)]" : "text-[var(--e-error)]"}`}>{msg.text}</span>}
      </div>
      {!porWa && lines.length === 0 && (
        <p className="mt-2 text-xs text-[var(--e-texto)]">Este perfil no tiene líneas habilitadas para campañas: se registran en Configuración → Perfil, nombres y líneas.</p>
      )}
    </div>
  );
}
