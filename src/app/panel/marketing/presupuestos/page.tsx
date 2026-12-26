import { EnlaceDetalle } from "@/components/ui/enlaces-navegacion";
import Link from "next/link";
import { requirePageSession } from "@/lib/acceso/pagina";
import { createAdminClient } from "@/lib/supabase/admin";
import { CargarPresupuesto } from "@/components/marketing/cargar-presupuesto";
import { AccionConPin } from "@/components/accion-con-pin";
import { AVISO_EN_DUDA, estaEnDuda, motivoDelRechazo, TEXTO_EN_DUDA } from "@/lib/marketing/presupuestos";
import { describirProgramacion, instanteAHoraArgentina } from "@/lib/marketing/programacion";
import { nextAllowedInstant } from "@/lib/contacto/reglas";
import { RUBRO_IDS } from "@/lib/rubros";
import { textoMotivoInteres } from "@/lib/captacion/lista-reglas";
import { retenidoPorRechazo } from "@/lib/marketing/presupuestos";

export const dynamic = "force-dynamic";

const ESTADO: Record<string, string> = {
  pedido: "Pedido (a preparar)",
  listo: "Listo (espera que la persona escriba)",
  programado: "Programado",
  enviado: "Enviado",
  aprobado: "Aprobado · cerrado",
  rechazado: "Rechazado",
  sin_respuesta: "Sin respuesta",
  anulado: "Anulado",
};

function horasDesde(iso: string) {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000);
}

/**
 * Marketing · Pide presupuesto (16/10). Lo que pidió cada persona, el plazo
 * de 24 h, la carga del archivo y el resultado. Pide presupuesto = Interesado
 * (06/12: captado es solo quien pide o acepta una llamada o reunión);
 * aprobado = cerrado.
 */
export default async function PidePresupuestoPage(props: { searchParams: Promise<{ ver?: string }> }) {
  const searchParams = await props.searchParams;
  const sesion = await requirePageSession();
  if (!sesion.ok) return sesion.fallback;
  const ver = searchParams.ver === "todos" ? "todos" : "abiertos";
  const s = createAdminClient();
  let q = s
    .from("marketing_budgets")
    .select("*, contacts(id, full_name, phone, qualification_data)")
    .order("pedido_at", { ascending: true })
    .limit(200);
  if (ver === "abiertos") q = q.in("estado", ["pedido", "listo", "enviado"]);
  const { data, error } = await q;
  const filas = (data ?? []) as any[];
  // El detalle técnico (p. ej. una migración sin aplicar) queda en el registro del servidor, no en la pantalla.
  if (error) console.error("Presupuestos: no se pudo leer la lista", error.message);
  // Para programar: mínimo dentro de 2 min; sugerido, la próxima media hora hábil.
  const ahora = new Date();
  const minimo = instanteAHoraArgentina(new Date(ahora.getTime() + 2 * 60_000));
  const media = 30 * 60_000;
  const proxima = new Date(Math.ceil((ahora.getTime() + 15 * 60_000) / media) * media);
  const sugerido = instanteAHoraArgentina(nextAllowedInstant(proxima) ?? proxima);
  // 06/12 (revisión de captados): «Interesado» visible donde se trabaja el caso. Sin la migración 0670 no hay
  // columna interest_state: la consulta falla sola y la pastilla no aparece.
  const idsContacto = [...new Set(filas.map((b) => b.contacts?.id).filter((x): x is string => typeof x === "string"))];
  const interesados = new Map<string, string | null>();
  if (idsContacto.length) {
    const { data: ops } = await (s.from("opportunities") as any)
      .select("contact_id, interest_state_reason")
      .eq("rubro_id", RUBRO_IDS.marketing)
      .eq("interest_state", "interesado")
      .neq("capture_state", "captado")
      .in("contact_id", idsContacto);
    for (const o of (ops ?? []) as { contact_id: string; interest_state_reason: string | null }[]) interesados.set(o.contact_id, o.interest_state_reason);
  }
  const { data: convs } = await s
    .from("conversations")
    .select("id, contacts(full_name, phone)")
    .eq("area", "marketing")
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .limit(150);
  const opcionesConv = ((convs ?? []) as any[]).map((c) => ({ valor: c.id as string, etiqueta: `${c.contacts?.full_name ?? "Sin nombre"} · ${c.contacts?.phone ?? "sin teléfono"}` }));

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wider text-gold-700">Trabajo diario</p>
          <h1 className="text-2xl font-semibold text-slate-900">Pide presupuesto</h1>
          <p className="text-sm text-slate-600">Prometimos el presupuesto en menos de 24 h. Al cargarlo se envía en el momento o el día y la hora que elijas (hora de Buenos Aires); si la ventana está cerrada se avisa con la plantilla. Después sigue el asistente, salvo que hayas tomado el chat.</p>
        </div>
        <nav className="flex gap-2 text-sm" aria-label="Filtro">
          <Link href="/panel/marketing/presupuestos" aria-current={ver === "abiertos" ? "page" : undefined} className={`tactil inline-flex items-center rounded-lg px-3 ${ver === "abiertos" ? "bg-slate-900 text-gold-100" : "border border-slate-300 bg-white"}`}>Abiertos</Link>
          <Link href="/panel/marketing/presupuestos?ver=todos" aria-current={ver === "todos" ? "page" : undefined} className={`tactil inline-flex items-center rounded-lg px-3 ${ver === "todos" ? "bg-slate-900 text-gold-100" : "border border-slate-300 bg-white"}`}>Todos</Link>
        </nav>
      </header>

      <details className="rounded-xl border border-slate-200 bg-white p-4">
        <summary className="tactil inline-flex cursor-pointer items-center text-sm font-semibold text-slate-900">Cargar un presupuesto nuevo</summary>
        <p className="mt-1 text-xs text-slate-600">Para un cliente de Kocos Marketing que no lo pidió por el agente. Después cargás el archivo y elegís si sale ahora o a un día y hora.</p>
        <div className="mt-2 max-w-md">
          <AccionConPin
            endpoint="/api/marketing/presupuestos"
            cuerpo={{ accion: "nuevo" }}
            etiqueta="Crear presupuesto"
            campos={[
              { nombre: "conversationId", etiqueta: "Cliente (conversación de WhatsApp de Marketing)", tipo: "select", requerido: true, opciones: opcionesConv },
              { nombre: "detalle", etiqueta: "Qué se presupuesta", tipo: "textarea", requerido: true },
            ]}
          />
        </div>
      </details>

      {error && (
        <p role="alert" className="text-sm text-red-700">
          No se pudo leer la lista de presupuestos. Probá recargar la página; si sigue igual, avisá al equipo.
        </p>
      )}
      {!error && filas.length === 0 && <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">No hay pedidos de presupuesto {ver === "abiertos" ? "abiertos" : "todavía"}.</p>}

      <ul className="space-y-3">
        {filas.map((b) => {
          const h = horasDesde(b.pedido_at);
          const vencido = b.estado === "pedido" && h >= 24;
          const c = b.contacts ?? {};
          const listo = b.estado === "listo";
          const enDuda = listo && estaEnDuda(b);
          const esperaSuHora = listo && !!b.envio_programado_at && !b.programado_procesado_at;
          const retenido = listo && retenidoPorRechazo(b);
          // 25/12: todo «listo» se puede cargar de nuevo. Se parte de lo ya cargado para no perder el total al corregir.
          const cargar = (
            <CargarPresupuesto budgetId={b.id} minimo={minimo} sugerido={sugerido} inicial={listo ? { monto: b.monto, moneda: b.moneda, alcance: b.alcance, plazo: b.plazo_entrega, notas: b.notas, cuando: esperaSuHora ? instanteAHoraArgentina(new Date(b.envio_programado_at)) : null } : undefined} />
          );
          const cambiarEnvio = (
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <AccionConPin
                endpoint="/api/marketing/presupuestos"
                cuerpo={{ accion: "programacion", budgetId: b.id }}
                etiqueta="Reprogramar"
                pidePin
                campos={[{ nombre: "cuando", etiqueta: "Nuevo día y hora (Buenos Aires)", tipo: "datetime-local", requerido: true, min: minimo, valorInicial: esperaSuHora ? instanteAHoraArgentina(new Date(b.envio_programado_at)) : sugerido }]}
              />
              <AccionConPin
                endpoint="/api/marketing/presupuestos"
                cuerpo={{ accion: "programacion", budgetId: b.id, cuando: "ahora" }}
                etiqueta="Enviar ahora"
                variante="secundaria"
                pidePin
                confirmacion={retenido ? "La persona contestó que no. ¿Mandar el presupuesto igual?" : "¿Mandar el presupuesto ahora?"}
              />
            </div>
          );
          return (
            <li key={b.id} className={`rounded-xl border bg-white p-4 ${vencido ? "border-red-300" : "border-slate-200"}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-900">
                    {c.full_name ?? "Sin nombre"}
                    {c.id && interesados.has(c.id) && (
                      <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 align-middle text-xs font-medium text-amber-900">
                        {textoMotivoInteres(interesados.get(c.id))}
                      </span>
                    )}
                  </p>
                  {c.id && interesados.has(c.id) && <p className="text-xs text-amber-900">Pidió presupuesto: todavía no pidió ni aceptó una llamada o reunión.</p>}
                  <p className="text-xs text-slate-600">
                    {c.phone ?? "—"} · {(c.qualification_data?.rubro_buscado as string) ?? "negocio"} · pedido hace {h} h
                  </p>
                </div>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${vencido ? "bg-red-100 text-red-800" : "bg-slate-100 text-slate-800"}`}>
                  {vencido ? "Vencido (+24 h)" : enDuda ? "Sin confirmar" : esperaSuHora ? ESTADO.programado : retenido ? "Listo (no se mandó)" : ESTADO[b.estado] ?? b.estado}
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-800">
                <strong>Pidió:</strong> {b.detalle_pedido}
              </p>
              <p className="text-xs text-slate-600">
                {b.servicios?.length ? `Servicios: ${b.servicios.join(", ")}. ` : ""}
                {b.presupuesto_mencionado ? `Inversión mencionada: ${b.presupuesto_mencionado}. ` : ""}
                {b.urgencia ? `Para: ${b.urgencia}.` : ""}
              </p>
              {b.monto != null && (
                <p className="mt-1 text-xs text-slate-700">
                  Presupuesto: {b.moneda} {Number(b.monto).toLocaleString("es-AR")}
                  {b.plazo_entrega ? ` · entrega ${b.plazo_entrega}` : ""}
                  {b.enviado_at ? ` · enviado ${new Date(b.enviado_at).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23", dateStyle: "short", timeStyle: "short" })}${b.enviado_via === "plantilla" ? " (tras la plantilla)" : ""}` : ""}
                </p>
              )}
              <div className="mt-2 flex flex-wrap gap-2 text-sm">
                {c.id && <EnlaceDetalle href={`/ficha/${c.id}`} className="tactil inline-flex items-center rounded-lg border border-slate-300 px-3">Ficha</EnlaceDetalle>}
                {b.conversation_id && <EnlaceDetalle href={`/panel/marketing/chats/${b.conversation_id}`} className="tactil inline-flex items-center rounded-lg border border-slate-300 px-3">Conversación</EnlaceDetalle>}
              </div>
              {enDuda && (
                <div role="status" className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
                  <p className="font-medium text-amber-900">{TEXTO_EN_DUDA}. No se reenvía solo, para que no le llegue dos veces. Fijate con la persona y elegí:</p>
                  {retenido && <p className="mt-1 text-amber-900">Después {motivoDelRechazo(b)}.</p>}
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                    <AccionConPin endpoint="/api/marketing/presupuestos" cuerpo={{ accion: "programacion", budgetId: b.id, cuando: "ya_salio" }} etiqueta="Ya le llegó" pidePin />
                    <AccionConPin
                      endpoint="/api/marketing/presupuestos"
                      cuerpo={{ accion: "programacion", budgetId: b.id, cuando: "ahora" }}
                      etiqueta="Mandarlo de nuevo"
                      variante="secundaria"
                      pidePin
                      confirmacion="Si el primero salió, le va a llegar dos veces. ¿Mandarlo de nuevo?"
                    />
                  </div>
                </div>
              )}
              {!enDuda && esperaSuHora && (
                <div className="mt-3 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm">
                  <p className="font-medium text-sky-900">Programado: sale el {describirProgramacion(new Date(b.envio_programado_at))} (hora de Buenos Aires). Si el cliente escribe antes, sale en ese momento. Después sigue el asistente, salvo que hayas tomado el chat.</p>
                  <details className="mt-2">
                    <summary className="tactil inline-flex cursor-pointer items-center text-xs font-medium text-sky-900">Cambiar la hora o mandarlo ya</summary>
                    {cambiarEnvio}
                  </details>
                </div>
              )}
              {listo && !enDuda && (b.programado_error || retenido) && (
                <p className="mt-2 text-sm font-medium text-red-700">
                  {retenido
                    ? `No se mandó: ${motivoDelRechazo(b)}. Podés cargarlo de nuevo, reprogramarlo, enviarlo ahora o anularlo.`
                    : b.programado_error === AVISO_EN_DUDA
                      ? AVISO_EN_DUDA
                      : `El envío programado falló: ${b.programado_error}. Revisalo y reprogramalo o mandalo a mano.`}
                </p>
              )}
              {listo && !enDuda && !esperaSuHora && (b.programado_error ? cambiarEnvio : b.archivo_path && (
                <details className="mt-2">
                  <summary className="tactil inline-flex cursor-pointer items-center text-xs font-medium text-slate-700">Reprogramar o mandarlo ya</summary>
                  {cambiarEnvio}
                </details>
              ))}
              {b.estado === "pedido" && cargar}
              {listo && !enDuda && (
                <details className="mt-2">
                  <summary className="tactil inline-flex cursor-pointer items-center text-xs font-medium text-slate-700">Cargar de nuevo (cambiar el archivo o el total)</summary>
                  <p className="mt-1 text-xs text-slate-600">Reemplaza el archivo y las fotos o videos que ya estaban.</p>
                  {cargar}
                </details>
              )}
              {b.estado === "pedido" && (
                <details className="mt-2">
                  <summary className="tactil inline-flex cursor-pointer items-center text-xs font-medium text-slate-700">Anular este pedido</summary>
                  <div className="mt-2 max-w-sm">
                    <AccionConPin
                      endpoint="/api/marketing/presupuestos"
                      cuerpo={{ accion: "resultado", budgetId: b.id, estado: "anulado" }}
                      etiqueta="Anular pedido"
                      variante="peligro"
                      confirmacion="¿Anular este pedido de presupuesto?"
                      exito="Pedido anulado."
                      campos={[{ nombre: "detalle", etiqueta: "Motivo (opcional)", tipo: "textarea" }]}
                    />
                  </div>
                </details>
              )}
              {["enviado", "listo"].includes(b.estado) && (
                <details className="mt-2">
                  <summary className="tactil inline-flex cursor-pointer items-center text-xs font-medium text-slate-700">Registrar resultado a mano</summary>
                  <div className="mt-2 max-w-sm">
                    <AccionConPin
                      endpoint="/api/marketing/presupuestos"
                      cuerpo={{ accion: "resultado", budgetId: b.id }}
                      etiqueta="Guardar resultado"
                      exito="Resultado guardado."
                      campos={[
                        { nombre: "estado", etiqueta: "Resultado", tipo: "select", requerido: true, opciones: [{ valor: "aprobado", etiqueta: "Aprobado (cerrado)" }, { valor: "rechazado", etiqueta: "Rechazado" }, { valor: "sin_respuesta", etiqueta: "Sin respuesta" }, { valor: "anulado", etiqueta: "Anulado" }] },
                        { nombre: "detalle", etiqueta: "Detalle", tipo: "textarea" },
                      ]}
                    />
                  </div>
                </details>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
