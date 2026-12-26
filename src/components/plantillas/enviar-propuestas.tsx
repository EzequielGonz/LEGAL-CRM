"use client";

import { clasesBoton } from "@/components/premium/boton";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { pedirConfirmacion } from "@/components/ui/dialogo-confirmar";
import { cantidad } from "@/lib/textos/pantalla";
import { perfilDeArea } from "@/lib/chat/reapertura";
import { SALUDOS_CORTOS, type PlantillaPropuesta } from "@/lib/plantillas/propuestas";

interface LineaView {
  id: string;
  label: string;
  area: string;
  active: boolean;
  access: { ok: boolean; missing: string[] };
}

const claveDe = (l: LineaView, una?: PlantillaPropuesta) => `${l.id}|${una?.nombre ?? ""}`;

/**
 * Envía a Meta, para su revisión, las plantillas propuestas del rubro de cada
 * línea. Primero muestra qué se enviaría y pide confirmación. No manda
 * mensajes a personas.
 * 25/12: el saludo corto para reabrir chats se puede mandar solo, sin las demás. El chat enlaza a `#saludo-corto`.
 */
export function EnviarPropuestas({ lines }: { lines: LineaView[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function enviar(linea: LineaView, una?: PlantillaPropuesta) {
    const lineId = linea.id;
    setBusy(claveDe(linea, una));
    setMsg(null);
    try {
      const call = (confirmar: boolean) =>
        fetch("/api/plantillas/enviar-a-meta", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ line_id: lineId, confirmar, ...(una ? { nombres: [una.nombre] } : {}) }),
        }).then(async (r) => ({ ok: r.ok, d: await r.json().catch(() => ({})) }));

      const prev = await call(false);
      if (!prev.ok) {
        setMsg({ ok: false, text: prev.d.error ?? (prev.d.faltantes ? `Falta: ${prev.d.faltantes.join(", ")}` : "No se pudo preparar el envío.") });
        return;
      }
      const resultados: any[] = prev.d.resultados ?? [];
      const nuevas = resultados.filter((x) => x.estado === "se_enviaría");
      const existentes = resultados.filter((x) => x.estado === "ya_existe").length;
      const conError = resultados.filter((x) => x.estado === "error");
      if (conError.length) {
        setMsg({ ok: false, text: `No se pudo comprobar la cuenta: ${conError[0].detalle ?? "error de Meta"}` });
        return;
      }
      if (nuevas.length === 0) {
        setMsg({ ok: true, text: una ? `«${una.nombre}» ya está en Meta. Usá «Leer plantillas de Meta» para ver su estado.` : `No hay plantillas nuevas para enviar (${existentes} ya existen en Meta).` });
        return;
      }
      const ok = await pedirConfirmacion({
        titulo: una ? "¿Mandar este saludo a Meta?" : "¿Enviar las plantillas a Meta?",
        texto: una
          ? `Se manda solo «${una.nombre}» a revisión, desde «${linea.label}»:\n\n${una.cuerpo}\n\nNo se envía ningún mensaje a personas.`
          : `Se enviarán ${cantidad(nuevas.length, "plantilla")} a Meta para su revisión (${existentes} ya existen y se omiten).\n\nNo se envía ningún mensaje a personas.`,
        confirmar: "Enviar a revisión",
      });
      if (!ok) {
        setMsg({ ok: true, text: "Envío cancelado. No se envió nada a Meta." });
        return;
      }
      const res = await call(true);
      if (!res.ok) {
        setMsg({ ok: false, text: res.d.error ?? "No se pudo enviar." });
        return;
      }
      const r: any[] = res.d.resultados ?? [];
      const enviadas = r.filter((x) => x.estado === "enviada_a_revision").length;
      const fallas = r.filter((x) => x.estado === "error");
      setMsg({
        ok: fallas.length === 0,
        text: `${cantidad(enviadas, "plantilla")} ${enviadas === 1 ? "enviada" : "enviadas"} a revisión de Meta.${
          fallas.length ? ` ${fallas.length} con error: ${fallas.map((x) => `${x.nombre} (${x.detalle})`).join("; ")}.` : ""
        } Usá «Leer plantillas de Meta» para ver su estado.`,
      });
      router.refresh();
    } catch {
      setMsg({ ok: false, text: "Se cortó la conexión. Antes de reintentar, usá «Leer plantillas de Meta» para ver si llegó." });
    } finally {
      setBusy(null);
    }
  }

  const activas = lines.filter((l) => l.active);
  if (activas.length === 0) return null;
  const saludos = SALUDOS_CORTOS.filter((p) => p.rubro === perfilDeArea(activas[0].area));
  return (
    <div className="space-y-2 rounded-lg border border-slate-200 p-3 text-sm">
      <p className="font-medium text-slate-800">Enviar propuestas a revisión de Meta</p>
      <p className="text-xs text-slate-500">
        Registra en la cuenta de WhatsApp Business de la línea las plantillas propuestas de este rubro. Meta las revisa (de minutos a 24 horas).
        No se envía ningún mensaje a personas; las que ya existen se omiten.
      </p>
      <div className="flex flex-wrap gap-2">
        {activas.map((l) => (
          <button
            key={l.id}
            type="button"
            onClick={() => enviar(l)}
            disabled={!l.access.ok || busy !== null}
            aria-busy={busy === claveDe(l)}
            title={l.access.ok ? "" : `Falta en la configuración privada: ${l.access.missing.join(", ")}`}
            className={clasesBoton("secundario", "sm")}
          >
            {busy === claveDe(l) ? "Enviando…" : `Enviar desde «${l.label}»`}
          </button>
        ))}
      </div>
      <div id="saludo-corto" tabIndex={-1} className="scroll-mt-24 space-y-3 border-t border-[var(--e-borde)] pt-3">
        <p className="font-medium text-[var(--e-texto)]">Saludo corto para reabrir un chat</p>
        {saludos.map((p, i) => (
          <div key={p.nombre} className="space-y-2">
            <p className="text-[var(--e-texto)] [overflow-wrap:anywhere]">«{p.cuerpo}»</p>
            <p className="text-xs text-[var(--e-texto-2)] [overflow-wrap:anywhere]">
              {i === 0 ? "Cuando Meta lo apruebe, viene elegido solo en el chat." : "Repuesto, por si Meta rechaza el corto. {{2}} es la marca."} Va como «{p.nombre}».
            </p>
            <div className="flex flex-wrap gap-2">
              {activas.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => enviar(l, p)}
                  disabled={!l.access.ok || busy !== null}
                  aria-busy={busy === claveDe(l, p)}
                  title={l.access.ok ? undefined : `Falta en la configuración privada: ${l.access.missing.join(", ")}`}
                  className={clasesBoton("secundario", "sm")}
                >
                  {busy === claveDe(l, p) ? "Enviando…" : `Mandar solo ${i === 0 ? "el saludo corto" : "el repuesto"} desde «${l.label}»`}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <p role="status" className={`text-xs ${msg?.ok ? "text-green-700" : "font-medium text-red-700"}`}>{msg?.text ?? ""}</p>
    </div>
  );
}
