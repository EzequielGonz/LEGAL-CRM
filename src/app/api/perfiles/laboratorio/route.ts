import { after, NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { mensajeVisible, respuestaErrorInterno } from "@/lib/error-publico";
import { esRubro, recursoDelPerfil, RUBROS, type Rubro } from "@/lib/laboratorio/reglas";
import { RUBRO_IDS } from "@/lib/rubros";
import { createAdminClient } from "@/lib/supabase/admin";
import { modelosDisponibles } from "@/lib/laboratorio/modelos";
import {
  LaboratorioError,
  aplicarRol,
  aplicarSiGana,
  bateriaDelPerfil,
  correrBateria,
  descartarVersion,
  archivarProveedor,
  archivarVersion,
  bibliotecaRoles,
  cambiarModeloVersion,
  comparativa,
  copiarRol,
  cortarPruebaAB,
  crearPruebaAB,
  crearProveedor,
  crearRol,
  crearRolGeneral,
  crearVersion,
  diferenciasParaAplicar,
  editarRolComoCopia,
  fichasDeVersion,
  leerSimulacion,
  listarSimulaciones,
  prepararSimulacion,
  resumenLaboratorio,
  revertirAplicacion,
} from "@/lib/laboratorio/servicio";
import { botsDeBase, cambiarInstrucciones, volverInstrucciones } from "@/lib/laboratorio/bot-base";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";
import { perfilQuePide, rechazoDeOtroPerfil } from "@/lib/separacion-perfiles";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * Laboratorio del bot (15/11).
 *
 * GET ?vista=resumen                         → versiones (con insignia), pruebas A/B, aplicaciones vigentes, proveedores.
 * GET ?vista=modelos                         → modelos de Gemini disponibles para la clave del servidor.
 * GET ?vista=biblioteca[&perfil=]            → roles (de un perfil, o de los 4) y generales, bases y campañas.
 * GET ?vista=fichas&perfil=&version=         → fichas de una versión para un perfil.
 * GET ?vista=diferencias&perfil=&version=    → qué cambia si se aplica una versión a todo el perfil.
 * GET ?vista=comparativa&perfiles=a,b&dias=  → cifras por versión y por variante de A/B.
 * GET ?vista=simulaciones | ?vista=simulacion&id=
 * GET ?vista=bateria&perfil=                → versión activa, candidatas con su último veredicto, plan y costo de la batería.
 * GET ?vista=simulaciones|simulacion[&perfil=] → con perfil, solo las corridas de ese perfil.
 * POST correr_bateria {perfil, version, confirmado} → batería completa contra la activa (202).
 * POST aplicar_version {perfil, simulacion, confirmado} → aplica solo si la versión ganó esa batería.
 * POST descartar_version {perfil, version, nota} → archiva la candidata con motivo (no se borra).
 * GET ?vista=bots&perfil=                   → bot de base del perfil (instrucciones que rigen hoy).
 * POST { accion, ... }                       → ver `acciones` abajo.
 *
 * Nada de esto envía mensajes ni toca Meta. Aplicar algo es manual, con
 * confirmación en pantalla y con vuelta atrás; todo queda en ops_change_log.
 */
function perfiles(v: string | null): Rubro[] {
  const lista = (v ?? "").split(",").filter(esRubro);
  return lista.length ? Array.from(new Set(lista)) : RUBROS;
}

function error(err: unknown, contexto: string) {
  if (err instanceof LaboratorioError) return NextResponse.json({ error: err.message }, { status: err.status });
  if (err instanceof Error && !(err as any).code) return NextResponse.json({ error: mensajeVisible(err, contexto) }, { status: 400 });
  return respuestaErrorInterno(err, contexto);
}

export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const url = new URL(request.url);
  const vista = url.searchParams.get("vista") ?? "resumen";
  const sinCache = { headers: { "Cache-Control": "no-store" } };
  try {
    // 25/12: cada rubro separado. Las pantallas que juntan los cuatro no dicen un perfil y ven todo.
    const pide = perfilQuePide(request);
    if (vista === "resumen") return NextResponse.json(await resumenLaboratorio(pide), sinCache);
    if (vista === "modelos") return NextResponse.json(await modelosDisponibles(), sinCache);
    if (vista === "biblioteca") {
      // 05/12: con ?perfil= llegan solo los del rubro (cada perfil ve lo suyo, filtrado en el servidor).
      const perfil = url.searchParams.get("perfil");
      if (perfil !== null && !esRubro(perfil)) return NextResponse.json({ error: "Perfil no válido." }, { status: 400 });
      return NextResponse.json(await bibliotecaRoles((perfil as Rubro | null) ?? pide), sinCache);
    }
    if (vista === "fichas" || vista === "diferencias") {
      const perfil = url.searchParams.get("perfil");
      const version = Number(url.searchParams.get("version"));
      if (!esRubro(perfil) || !Number.isInteger(version) || version < 1) return NextResponse.json({ error: "Perfil o versión no válidos." }, { status: 400 });
      if (vista === "fichas") return NextResponse.json({ fichas: await fichasDeVersion(version, perfil) }, sinCache);
      return NextResponse.json(await diferenciasParaAplicar(perfil, version), sinCache);
    }
    if (vista === "comparativa") {
      const dias = Number(url.searchParams.get("dias") ?? 14) || 14;
      const nombrados = (url.searchParams.get("perfiles") ?? "").split(",").filter(esRubro);
      const otro = rechazoDeOtroPerfil(request, nombrados.map((perfil) => ({ perfil })));
      if (otro) return otro;
      return NextResponse.json(await comparativa(pide ? [pide] : perfiles(url.searchParams.get("perfiles")), dias), sinCache);
    }
    if (vista === "bots") {
      const perfil = url.searchParams.get("perfil");
      if (!esRubro(perfil)) return NextResponse.json({ error: "Perfil no válido." }, { status: 400 });
      return NextResponse.json({ bots: await botsDeBase(perfil) }, sinCache);
    }
    // 12/12: con ?perfil= (la pestaña de un perfil) solo se ven las corridas de ese perfil.
    const perfilVista = url.searchParams.get("perfil");
    if ((vista === "simulaciones" || vista === "simulacion" || vista === "bateria") && perfilVista !== null && !esRubro(perfilVista)) {
      return NextResponse.json({ error: "Perfil no válido." }, { status: 400 });
    }
    const soloPerfil = (perfilVista as Rubro | null) ?? pide;
    if (vista === "bateria") {
      if (!soloPerfil) return NextResponse.json({ error: "Falta el perfil." }, { status: 400 });
      return NextResponse.json(await bateriaDelPerfil(soloPerfil), sinCache);
    }
    if (vista === "simulaciones") return NextResponse.json({ simulaciones: await listarSimulaciones(soloPerfil) }, sinCache);
    if (vista === "simulacion") {
      const id = url.searchParams.get("id");
      if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Falta la simulación o no es válida." }, { status: 400 });
      return NextResponse.json({ simulacion: await leerSimulacion(id, soloPerfil) }, sinCache);
    }
    return NextResponse.json({ error: "Vista no válida." }, { status: 400 });
  } catch (err) {
    return error(err, `laboratorio GET ${vista}`);
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const esUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const uuidONulo = (v: unknown): string | null => (esUuid(v) ? v : null);

export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Pedido no válido." }, { status: 400 });
  const accion = typeof body.accion === "string" ? body.accion : "";
  const freno = ["aplicar_version", "aplicar_rol", "volver_atras", "crear_ab", "cortar_ab", "instrucciones_bot", "volver_instrucciones", "modelo_version"].includes(accion) ? respuestaDiferidoFrenado("cambiar el bot que contesta") : null;
  if (freno) return freno;
  // Quién hizo el cambio: la sesión (id corto, no es un dato personal); si no hay, «panel».
  const actor = auth.session?.sid ? `panel:${String(auth.session.sid).slice(0, 8)}` : "panel";
  const texto = (v: unknown) => (typeof v === "string" ? v : "");
  const faltaId = (que: string) => NextResponse.json({ error: `Falta ${que} o no es válido.` }, { status: 400 });
  // 06/12 (revisión de Ingeniería): el Laboratorio es una pestaña de cada perfil. Las acciones por id comprueban que el
  // recurso (aplicación, prueba A/B o rol de origen) sea de ese perfil: nada de un rubro se toca desde otro.
  const delCuerpo: Rubro | null = esRubro(body.perfil) ? (body.perfil as Rubro) : null;
  // 25/12: si el cuerpo no dice el perfil, vale el de la página. Las pantallas que juntan los cuatro no dicen ninguno.
  const perfilPedido: Rubro | null = delCuerpo ?? perfilQuePide(request);
  const ajeno = () => NextResponse.json({ error: "Eso es de otro perfil: no se cruzan rubros." }, { status: 403 });
  const delPerfil = async (tabla: string, id: string, columnas: string) => {
    const { data } = await createAdminClient().from(tabla as any).select(columnas).eq("id", id).maybeSingle();
    return recursoDelPerfil(data as any, perfilPedido as Rubro, RUBRO_IDS[perfilPedido as Rubro]);
  };
  if (["volver_atras", "rol_copia_editada", "copiar_rol", "cortar_ab"].includes(accion) && !delCuerpo) {
    return NextResponse.json({ error: "Falta el perfil." }, { status: 400 });
  }
  // 12/12: desde la pestaña de un perfil, una versión de varios perfiles no se toca (se maneja desde la pantalla general).
  const versionAjena = async () => {
    if (!perfilPedido) return false;
    const { data } = await createAdminClient().from("bot_lab_versiones" as any).select("rubros").eq("version", Number(body.version)).maybeSingle();
    const rubros: unknown = (data as any)?.rubros;
    return Array.isArray(rubros) && !(rubros.length === 1 && rubros[0] === perfilPedido);
  };
  try {
    switch (accion) {
      case "crear_version":
        if (perfilPedido && !(Array.isArray(body.rubros) && body.rubros.length === 1 && body.rubros[0] === perfilPedido)) return ajeno();
        return NextResponse.json(await crearVersion(body, actor));
      case "modelo_version":
        if (await versionAjena()) return ajeno();
        await cambiarModeloVersion(Number(body.version), texto(body.modelo) || null, actor);
        return NextResponse.json({ ok: true });
      case "archivar_version":
        if (await versionAjena()) return ajeno();
        await archivarVersion(Number(body.version), texto(body.nota), actor);
        return NextResponse.json({ ok: true });
      case "aplicar_version": {
        // 12/12: regla del laboratorio y del Cerebro: una versión solo se aplica si ganó la batería del perfil
        // contra la que rige. Queda en bot_lab_aplicaciones y se puede volver atrás.
        if (!esRubro(body.perfil)) return NextResponse.json({ error: "Perfil no válido" }, { status: 400 });
        if (body.confirmado !== true) return NextResponse.json({ error: "Falta confirmar el cambio." }, { status: 400 });
        if (!esUuid(body.simulacion)) return NextResponse.json({ error: "Solo se aplica una versión que ganó la batería contra la activa: corré la batería y aplicá desde su resultado." }, { status: 400 });
        return NextResponse.json(await aplicarSiGana(body.perfil, body.simulacion, actor));
      }
      case "correr_bateria": {
        if (!esRubro(body.perfil)) return NextResponse.json({ error: "Perfil no válido" }, { status: 400 });
        if (body.confirmado !== true) return NextResponse.json({ error: "Falta confirmar el costo de la batería." }, { status: 400 });
        const { id, completar } = await correrBateria(body.perfil, body.version, actor);
        after(completar);
        return NextResponse.json({ ok: true, id }, { status: 202 });
      }
      case "descartar_version": {
        if (!esRubro(body.perfil)) return NextResponse.json({ error: "Perfil no válido" }, { status: 400 });
        return NextResponse.json(await descartarVersion(body.perfil, Number(body.version), texto(body.nota), actor));
      }
      case "aplicar_rol": {
        if (!esRubro(body.perfil)) return NextResponse.json({ error: "Perfil no válido" }, { status: 400 });
        if (body.confirmado !== true) return NextResponse.json({ error: "Falta confirmar el cambio." }, { status: 400 });
        const tipo = body.tipo;
        if (!["rol_perfil", "rol_tipo_consulta", "rol_base", "rol_campana"].includes(tipo)) return NextResponse.json({ error: "Destino no válido." }, { status: 400 });
        if (body.rol_id && !esUuid(body.rol_id)) return faltaId("el rol");
        return NextResponse.json(
          await aplicarRol({ tipo, rubro: body.perfil, rolId: uuidONulo(body.rol_id), tipoConsulta: body.tipo_consulta, baseId: uuidONulo(body.base_id), campaignId: uuidONulo(body.campaign_id) }, actor)
        );
      }
      case "volver_atras":
        if (!esUuid(body.id)) return faltaId("la aplicación");
        if (body.confirmado !== true) return NextResponse.json({ error: "Falta confirmar la vuelta atrás." }, { status: 400 });
        if (!(await delPerfil("bot_lab_aplicaciones", body.id, "rubro"))) return ajeno();
        return NextResponse.json(await revertirAplicacion(body.id, texto(body.nota), actor));
      case "rol_nuevo":
        if (!esRubro(body.perfil)) return NextResponse.json({ error: "Perfil no válido" }, { status: 400 });
        return NextResponse.json({ rol: await crearRol(body.perfil, body, actor) });
      case "rol_copia_editada":
        if (!esUuid(body.rol_id)) return faltaId("el rol");
        if (!(await delPerfil("agent_roles", body.rol_id, "rubro_id"))) return ajeno();
        return NextResponse.json({ rol: await editarRolComoCopia(body.rol_id, body, actor) });
      case "copiar_rol":
        if (!esRubro(body.destino)) return NextResponse.json({ error: "Perfil de destino no válido" }, { status: 400 });
        if (!esUuid(body.rol_id) && !esUuid(body.general_id)) return faltaId("el rol");
        // El destino es el perfil de la pestaña y el rol de origen también (los generales no tienen rubro).
        if (body.destino !== perfilPedido) return ajeno();
        if (esUuid(body.rol_id) && !(await delPerfil("agent_roles", body.rol_id, "rubro_id"))) return ajeno();
        return NextResponse.json({ rol: await copiarRol({ rolId: uuidONulo(body.rol_id), generalId: uuidONulo(body.general_id) }, body.destino, actor) });
      case "rol_general":
        return NextResponse.json({ rol: await crearRolGeneral(body, actor) });
      case "proveedor":
        return NextResponse.json(await crearProveedor(body, actor));
      case "archivar_proveedor":
        if (!esUuid(body.id)) return faltaId("el proveedor");
        await archivarProveedor(body.id, actor);
        return NextResponse.json({ ok: true });
      case "crear_ab": {
        if (!esRubro(body.perfil)) return NextResponse.json({ error: "Perfil no válido" }, { status: 400 });
        if (body.confirmado !== true) return NextResponse.json({ error: "Falta confirmar la prueba." }, { status: 400 });
        if (!esUuid(body.campaign_id)) return faltaId("la campaña");
        return NextResponse.json(await crearPruebaAB({ rubro: body.perfil, campaignId: body.campaign_id, version: body.version, modelo: body.modelo, porcentaje: body.porcentaje, dias: body.dias }, actor));
      }
      case "cortar_ab":
        if (!esUuid(body.id)) return faltaId("la prueba");
        if (!(await delPerfil("bot_lab_pruebas_ab", body.id, "rubro"))) return ajeno();
        return NextResponse.json(await cortarPruebaAB(body.id, texto(body.nota), actor));
      case "instrucciones_bot":
      case "volver_instrucciones": {
        // 15/11: bot de base (lo que responde hoy). Siempre a mano y con confirmación.
        if (!esRubro(body.perfil)) return NextResponse.json({ error: "Perfil no válido" }, { status: 400 });
        if (!esUuid(body.agente_id)) return faltaId("el bot");
        if (body.confirmado !== true) return NextResponse.json({ error: "Falta confirmar el cambio." }, { status: 400 });
        if (accion === "volver_instrucciones") return NextResponse.json(await volverInstrucciones(body.perfil, body.agente_id, actor));
        return NextResponse.json(await cambiarInstrucciones(body.perfil, body.agente_id, body.instrucciones, body.anterior, actor));
      }
      case "simular": {
        const elegidos: Rubro[] = Array.isArray(body.rubros) ? body.rubros.filter(esRubro) : [];
        const otro = rechazoDeOtroPerfil(request, elegidos.map((perfil) => ({ perfil })), body);
        if (otro) return otro;
        const { id, completar } = await prepararSimulacion(body, actor);
        after(completar);
        return NextResponse.json({ ok: true, id }, { status: 202 });
      }
      default:
        return NextResponse.json({ error: "Acción no válida." }, { status: 400 });
    }
  } catch (err) {
    return error(err, `laboratorio POST ${accion}`);
  }
}
