import { esPreviewPanel, permitePreview } from "@/lib/acceso/preview";
import { NextResponse, type NextRequest } from "next/server";
import {
  SESSION_COOKIE,
  SESSION_REFRESH_AFTER_SECONDS,
  sessionCookieOptions,
  signSession,
  validateSession,
} from "@/lib/acceso/session";
import { COOKIE_PERFIL, equivalenteEnPerfil, esCargaDeDocumento, esRutaRaizJuridico, opcionesCookiePerfil, perfilDeReferente, perfilDeRuta } from "@/lib/perfil-ruta";
import { esSlugPerfil } from "@/lib/marca";

/**
 * Acceso con PIN general compartido (Etapa 1 · bloque 1.1).
 *
 * Todo el panel y toda la API requieren sesión, salvo lo que por naturaleza
 * llega de afuera y tiene su propia verificación:
 * - /login y /api/acceso/ingresar (para poder ingresar);
 * - /api/webhooks/* (Meta/WhatsApp: se verifica la firma X-Hub-Signature-256);
 * - /api/campaigns/tick, /api/oficina/gemini-tanda, /api/agentes/entrenamiento/latido y
 *   /api/cerebro/informe-semanal (tareas programadas: se verifica CRON_SECRET; el informe
 *   también acepta la sesión del panel, comprobada en la ruta);
 * - /api/oficina/empresa/latido (11/12: latido de la empresa de agentes; CRON_SECRET o la
 *   sesión del panel para «Correr un turno ahora», comprobados en la ruta);
 * - /landing y /api/landing (formulario público, con límite por origen);
 * - archivos de la app instalable (manifiesto, service worker, íconos).
 */
const PUBLIC_PATHS: RegExp[] = [
  /^\/login\/?$/,
  /^\/api\/acceso\/ingresar\/?$/,
  /^\/api\/webhooks\//,
  /^\/api\/campaigns\/tick\/?$/,
  /^\/api\/oficina\/gemini-tanda\/?$/,
  // 11/12: latido de la empresa de agentes (se protege en la ruta: CRON_SECRET o sesión).
  /^\/api\/oficina\/empresa\/latido\/?$/,
  /^\/api\/cerebro\/informe-semanal\/?$/,
  /^\/api\/agentes\/entrenamiento\/latido\/?$/,
  /^\/landing\/?$/,
  /^\/api\/landing\/?$/,
  /^\/manifest\.webmanifest$/,
  /^\/sw\.js$/,
  /^\/offline\.html$/,
  /^\/iconos\//,
];

const RETRY_PAGE = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="refresh" content="6"><title>Un momento</title><style>body{font-family:system-ui,sans-serif;background:#f6f8fc;color:#0f1c34;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;padding:24px}main{max-width:28rem;background:#fff;border:1px solid #d3ddee;border-radius:12px;padding:28px}h1{font-size:1.25rem;margin:0 0 12px}p{margin:0 0 12px;line-height:1.5}a{color:#2f4266}</style></head><body><main><h1>No se pudo comprobar la sesión</h1><p>La base de datos no respondió. Tu sesión sigue abierta: esta página vuelve a intentar sola en unos segundos.</p><p><a href="">Reintentar ahora</a></p></main></body></html>`;

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (esPreviewPanel() && !permitePreview(pathname, request.method)) {
    return NextResponse.json({ error: "Vista previa de solo lectura. No se hizo ningún cambio." }, { status: 403 });
  }

  if (PUBLIC_PATHS.some((re) => re.test(pathname))) {
    return NextResponse.next();
  }

  const check = await validateSession(request.cookies.get(SESSION_COOKIE)?.value);

  if (check.status === "valida") {
    // 13/11 · cada rubro separado. Una pantalla de la raíz (panel de Jurídico)
    // pedida desde otro perfil se resuelve dentro de ese perfil: un enlace
    // suelto ya no cambia de perfil sin avisar. El perfil de origen sale de la
    // página desde la que se navega; si esa no lo dice, no se redirige.
    const esPagina = !pathname.startsWith("/api/") && request.method === "GET";
    const perfilParam = request.nextUrl.searchParams.get("perfil");
    if (esPagina && esRutaRaizJuridico(pathname) && perfilParam !== "juridico") {
      // Solo cuenta si se llega navegando desde el propio panel: una dirección escrita a mano o un marcador se respetan.
      const referente = request.headers.get("referer");
      const desdeElPanel = !!referente && referente.startsWith(`${request.nextUrl.origin}/`);
      // 18/11: ya no se usa «el último perfil usado» como respaldo. Desde la portada de Perfiles, una ficha,
      // un chat o el Asistente (páginas que no dicen de qué perfil son) un botón a una pantalla de Jurídico
      // terminaba en otro perfil. Solo se redirige si la página de origen dice su perfil.
      const origen = desdeElPanel ? perfilDeReferente(referente, request.nextUrl.origin) : null;
      const destino = equivalenteEnPerfil(pathname, search, esSlugPerfil(perfilParam) ? perfilParam : origen);
      if (destino) return NextResponse.redirect(new URL(destino, request.url));
    }
    // 12/12 (PC-11): la pantalla sabe qué se pidió, para volver ahí si primero hay que elegir perfil.
    let response: NextResponse;
    if (esPagina) {
      const cabeceras = new Headers(request.headers);
      cabeceras.set("x-ruta", `${pathname}${search}`);
      response = NextResponse.next({ request: { headers: cabeceras } });
    } else response = NextResponse.next();
    // 4/12: solo en cargas de página. Las precargas de enlaces (que acá no se distinguen de un clic) ya no pisan
    // el último perfil usado; la navegación interna la recuerda la pantalla al mostrarse (RecordarPerfil).
    // 05/12: la pantalla real dentro del video de la Oficina (un marco propio, destino «iframe») tampoco cambia
    // el perfil activo (rubros separados): solo cuenta el destino «document».
    const cargaReal = esPagina && esCargaDeDocumento(request.headers.get("sec-fetch-dest"), request.headers.get("sec-purpose") ?? request.headers.get("purpose"));
    const perfilVisto = cargaReal ? perfilDeRuta(pathname, perfilParam) : null;
    if (perfilVisto && request.cookies.get(COOKIE_PERFIL)?.value !== perfilVisto) {
      response.cookies.set(COOKIE_PERFIL, perfilVisto, opcionesCookiePerfil());
    }
    // Mientras se use, la cookie se renueva (conserva la fecha de ingreso: a los 30 días vence igual).
    const ageSeconds = Math.floor(Date.now() / 1000) - check.session.iat;
    if (ageSeconds > SESSION_REFRESH_AFTER_SECONDS) {
      const renewed = await signSession({ ...check.session, ini: check.session.ini ?? check.session.iat, iat: Math.floor(Date.now() / 1000) });
      response.cookies.set(SESSION_COOKIE, renewed, sessionCookieOptions());
    }
    return response;
  }

  // Bloque 1.12: la vigencia no se pudo comprobar (base sin responder). No se
  // acepta por las dudas ni se borra la cookie: error recuperable.
  if (check.status === "no_comprobable") {
    const headers = { "Retry-After": "5", "Cache-Control": "no-store" };
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        {
          error: "No se pudo comprobar la sesión en este momento. Volvé a intentar en unos segundos; no hace falta ingresar de nuevo.",
          code: "sesion_no_comprobable",
          reintentar: true,
        },
        { status: 503, headers }
      );
    }
    return new NextResponse(RETRY_PAGE, { status: 503, headers: { ...headers, "Content-Type": "text/html; charset=utf-8" } });
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      {
        error:
          check.status === "revocada"
            ? "La sesión se cerró en todos los dispositivos. Ingresá de nuevo con el PIN."
            : check.status === "vencida"
            ? "La sesión venció. Ingresá de nuevo con el PIN."
            : "Sesión requerida. Ingresá con el PIN del panel.",
        code: `sesion_${check.status}`,
      },
      { status: 401 }
    );
  }

  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  if (pathname !== "/" && pathname !== "/inicio") {
    loginUrl.searchParams.set("next", `${pathname}${search}`);
  }
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
