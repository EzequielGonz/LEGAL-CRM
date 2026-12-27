import { fileURLToPath } from "node:url";
import { huellaDelCodigo } from "./src/lib/conocimiento/huella-codigo.mjs";
import avisoPerdido from "./scripts/react-aviso-perdido.cjs";

// 13/11 · Política de contenido del navegador. Limita de dónde puede cargar
// cosas una página del panel: si algún texto ajeno (un mensaje de un contacto,
// una base, una página analizada) llegara a colarse como código, no puede
// traer programas de afuera, mandar datos a otro sitio, meter el panel en un
// marco ni cambiar a dónde envían los formularios. Los scripts y estilos en
// línea siguen permitidos porque Next los necesita; cerrarlos del todo pide
// firmar cada script, y va con la subida de versión de Next.
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "production" ? "" : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  // Fotos y logos: propios, del almacenamiento privado y de las redes (siempre por https).
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https:",
  "font-src 'self' data:",
  // Llamadas del navegador: al propio panel y al almacenamiento (subida de archivos).
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
  // Único marco externo: la vista previa de Instagram en Redes.
  "frame-src 'self' https://www.instagram.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  // 05/12: el video de la Oficina muestra el panel real dentro del panel (mismo sitio, nunca afuera).
  "frame-ancestors 'self'",
].join("; ");

/** @type {import('next').NextConfig} */
const nextConfig = {
  // 25/12: con qué código se compiló, para saber si el mapa del código quedó viejo.
  env: { CRM_HUELLA_CODIGO: huellaDelCodigo(process.cwd()) ?? "" },
  // 22/11: Jarvis consulta la memoria del cerebro (cerebro/**/*.md) desde estas rutas.
  outputFileTracingIncludes: {
    // 11/12 (orden 22): todas las piezas toman su contexto del núcleo común del Cerebro, que lee
    // además ORDENES.md (en la raíz) y el índice del mapa. Por eso viajan con cada ruta que lo usa.
    "/api/jarvis/**": ["./cerebro/**/*.md", "./ORDENES.md", "./cerebro/mapa-indice/indice.json"],
    "/api/asistente/**": ["./cerebro/**/*.md", "./ORDENES.md", "./cerebro/mapa-indice/indice.json"],
    // 22/11: «Preguntale al cerebro» y «Decisiones y órdenes» leen los .md desde la página y su ruta.
    "/api/cerebro/**": ["./cerebro/**/*.md", "./ORDENES.md", "./cerebro/mapa-indice/indice.json"],
    // 27/11: Gemini en la Oficina recibe contexto del cerebro y de los mapas.
    // 11/12: el Director de la empresa de agentes lee además los hallazgos de las auditorías (reviews/).
    "/api/oficina/**": ["./cerebro/**/*.md", "./reviews/**/*.md", "./ORDENES.md", "./cerebro/mapa-indice/indice.json"],
    "/oficina": ["./cerebro/**/*.md", "./ORDENES.md", "./cerebro/mapa-indice/indice.json"],
    "/cerebro": ["./cerebro/**/*.md", "./ORDENES.md", "./cerebro/mapa-indice/indice.json"],
    // 06/12: visor de la memoria (adonde llevan las fuentes de «Preguntale» y el buscador del Mapa).
    "/cerebro/archivo": ["./cerebro/**/*.md"],
    // 11/12 (orden 22): el chat Claude y Claude Code del panel también leen el núcleo común.
    "/api/claude/**": ["./cerebro/**/*.md", "./ORDENES.md", "./cerebro/mapa-indice/indice.json"],
    "/api/claude-code/**": ["./cerebro/**/*.md", "./ORDENES.md", "./cerebro/mapa-indice/indice.json"],
    "/api/bandeja-claude/**": ["./cerebro/**/*.md", "./ORDENES.md", "./cerebro/mapa-indice/indice.json"],
    // 11/12: modo Agente de Claude. «Preparar agente» sube las skills del proyecto desde el disco
    // y las herramientas del panel leen el cerebro y el índice del mapa.
    "/api/claude/agente/**": [
      "./.claude/skills/{kocos-*,accesos,memoria,oficina}/SKILL.md",
      "./cerebro/**/*.md",
      "./ORDENES.md",
      "./cerebro/mapa-indice/indice.json",
    ],
  },
  // 13/11 (seguridad): el panel no usa el optimizador de imágenes de Next; se apaga
  // para que su dirección (/_next/image) no quede expuesta a los fallos conocidos.
  images: { unoptimized: true },
  // 22/11 (velocidad): sin la cabecera X-Powered-By, con compresión y con imports finos de las
  // librerías con barrel (solo se empaquetan las piezas que se usan; el resultado visible es el mismo).
  poweredByHeader: false,
  compress: true,
  experimental: {
    optimizePackageImports: ["date-fns", "@supabase/supabase-js", "@react-three/drei", "three"],
    // Con `webpack` propio, Next deja de compilar en un proceso aparte: se pide que siga igual que antes.
    webpackBuildWorker: true,
  },
  // 26/12: sin esto, tocar un filtro a veces no cambia la pantalla. El motivo está en el archivo.
  webpack(config) {
    config.module.rules.push({ test: avisoPerdido.ARCHIVO, use: [{ loader: fileURLToPath(new URL("./scripts/react-aviso-perdido.cjs", import.meta.url)) }] });
    return config;
  },
  eslint: {
    ignoreDuringBuilds: false,
  },
  // Con Next 15 la navegación ya no muestra copias viejas: el ajuste `staleTimes` dejó de hacer falta.
  // Bloque 1.12: encabezados de seguridad para todas las respuestas.
  // 13/11: se suma la política de contenido (ver CSP arriba).
  // 24/10: la vista de Teléfono se retiró; el panel normal se adapta al celular.
  async redirects() {
    return [
      { source: "/telefono", destination: "/perfiles", permanent: false },
      // 24/12 (NAV-9): cada dirección vieja del teléfono lleva a la pantalla del mismo perfil. Van antes de la general.
      // Jurídico vive en la raíz y lleva ?perfil=juridico (igual que `enlaceDePerfil`).
      { source: "/telefono/:slug(juridico|coberturas_medicas|agencia_0km|marketing)/clientes", destination: "/conversaciones?perfil=:slug&grupo=captados", permanent: false },
      { source: "/telefono/juridico/campana", destination: "/campanas?perfil=juridico", permanent: false },
      { source: "/telefono/juridico/estadisticas", destination: "/estadisticas?perfil=juridico", permanent: false },
      { source: "/telefono/:slug(coberturas_medicas|agencia_0km|marketing)/campana", destination: "/panel/:slug/campanas", permanent: false },
      { source: "/telefono/:slug(coberturas_medicas|agencia_0km|marketing)/estadisticas", destination: "/panel/:slug/estadisticas", permanent: false },
      { source: "/telefono/:path*", destination: "/perfiles", permanent: false },
      // 05/12: el asistente general se retiró; hay un solo Jarvis (pantalla completa en /asistente, alcance «Los cuatro perfiles»).
      { source: "/asistente-general", destination: "/asistente", permanent: false },
      { source: "/jarvis", destination: "/asistente", permanent: false },
      // 12/12 (PC-10): direcciones escritas a mano que daban 404.
      { source: "/mapa", destination: "/cerebro", permanent: false },
      { source: "/landings", destination: "/landing", permanent: false },
    ];
  },
  async headers() {
    return [
      { source: "/modelos/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }] },
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: CSP },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), payment=(), usb=()" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
        ],
      },
    ];
  },
};

export default nextConfig;
