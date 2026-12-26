import type { Metadata, Viewport } from "next";
import { Inter_Tight, Playfair_Display } from "next/font/google";
// 20/12: una sola hoja global (orden 34, «una sola capa»; plan rector 1.10 a 1.13). Las 12 hojas que se apilaban
// acá quedaron fundidas en panel-base.css, en el mismo orden de cascada; las originales están en docs/archivo-css/.
import "./panel-base.css";
import { Suspense } from "react";
import { SCRIPT_MODO } from "@/lib/modo";
import { SCRIPT_PRIMERA_ENTRADA } from "@/lib/primera-carga";
import { RecordarPerfil } from "@/components/perfiles/recordar-perfil";
import { AyudaGlobal } from "@/components/ayuda/ayuda-global";
import { JarvisGlobal } from "@/components/jarvis/jarvis-global";
import { MarcaEntorno } from "@/components/ui/marca-entorno";

// Fuentes autoalojadas por Next (16/10). 10/12 · retoque visual (plan C): de cinco familias a las
// dos de siempre. Inter Tight (variable, todos los pesos) para toda la operación y Playfair Display
// (variable, normal e itálica de verdad) para la marca, los títulos de entrada y las palabras
// recuadradas. JetBrains Mono e Instrument Serif quedan archivadas: sus variables (--font-mono y
// --font-cartel) apuntan ahora a estas dos (ver `style` del <html>), así ninguna hoja cae a Georgia
// ni a una itálica falsa.
const sans = Inter_Tight({ subsets: ["latin"], display: "swap", variable: "--font-sans" });
const serif = Playfair_Display({ subsets: ["latin"], style: ["normal", "italic"], display: "swap", variable: "--font-serif" });

/** Variables de las familias archivadas, redirigidas a las dos que quedan. */
const FUENTES_UNIFICADAS = {
  "--font-mono": "var(--font-sans)",
  "--font-cartel": "var(--font-serif)",
} as React.CSSProperties;

// 22/11: la fundación premium (sección 08 de panel-base.css, antes premium.css) usa estas mismas fuentes del panel: el dueño pidió mantener
// la estética clásica, así que no se cargan fuentes nuevas.

export const viewport: Viewport = {
  themeColor: "#15171C",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  // «Pantalla · Marca»: cada pantalla pone su nombre; dentro de un perfil, el
  // menú lo completa con la marca del perfil (rediseño 17/10, bloque 2).
  title: { default: "Panel central", template: "%s · Panel central" },
  description: "Panel central: prospectos, conversaciones, agenda y campañas.",
  // El panel ya no pide login, así que como capa extra de resguardo se le
  // pide a los buscadores que no lo indexen (esto no reemplaza ningún tipo
  // de protección de acceso, solo evita que aparezca en resultados de
  // búsqueda de Google y similares).
  robots: { index: false, follow: false },
  // App instalable (bloque 1.9): manifiesto, íconos y modo pantalla completa en iPhone.
  manifest: "/manifest.webmanifest",
  // Marca maestra (lámpara): SVG para navegadores actuales, PNG de 16/32 px de respaldo.
  icons: {
    icon: [
      { url: "/iconos/marca.svg", type: "image/svg+xml" },
      { url: "/marca/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/marca/favicon-16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: { url: "/marca/apple-touch-icon.png", sizes: "180x180" },
  },
  appleWebApp: { capable: true, title: "Panel central", statusBarStyle: "black-translucent" },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" data-modo="oscuro" suppressHydrationWarning className={`${sans.variable} ${serif.variable}`} style={FUENTES_UNIFICADAS}>
      <head>
        {/* 24/10: modo oscuro premium por defecto; el claro se elige en el menú y se recuerda. */}
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_MODO }} />
        {/* 11/12 (revisión Emil #10): la entrada animada solo en la primera carga de la sesión. */}
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_PRIMERA_ENTRADA }} />
      </head>
      <body className="antialiased">
        {/* 25/12 (etapa 0B): solo en la preview o en un ensayo; en producción no agrega nada. */}
        <MarcaEntorno />
        {children}
        {/* 4/12: recuerda el perfil de la pantalla que se está mostrando (no el de una precarga). */}
        <Suspense fallback={null}>
          <RecordarPerfil />
        </Suspense>
        {/* 10/12 (B1): búsqueda Ctrl+K y modo tutorial, una sola vez para todo el panel (no en /login ni /landing). */}
        <AyudaGlobal />
        <JarvisGlobal />
      </body>
    </html>
  );
}
