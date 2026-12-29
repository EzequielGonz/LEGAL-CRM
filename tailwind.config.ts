import type { Config } from "tailwindcss";

// Sistema visual por perfil (16/10): slate (base) y gold (acento) leen
// variables CSS definidas en globals.css. Cada perfil cambia su paleta con
// data-tema="<slug>"; las clases existentes (bg-slate-900, text-gold-200,
// bg-gold-500/20…) siguen funcionando, opacidad incluida.
const PASOS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
function escala(nombre: "slate" | "gold") {
  return Object.fromEntries(PASOS.map((p) => [p, `rgb(var(--c-${nombre}-${p}) / <alpha-value>)`]));
}

const config: Config = {
  // 11/12 · revisión Emil #4: las utilidades `hover:` solo actúan con mouse; en el celular quedaban pegadas al tocar.
  future: { hoverOnlyWhenSupported: true },
  content: [
    "./src/app/**/*.{ts,tsx}",
    "./src/components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        civil: {
          DEFAULT: "#1d4ed8",
          light: "#dbeafe",
        },
        penal: {
          DEFAULT: "#7c2d12",
          light: "#fee2e2",
        },
        // slate = base del perfil, gold = acento del perfil (ver globals.css).
        slate: escala("slate"),
        gold: escala("gold"),
      },
      // 10/12 · retoque visual (plan C): las dos familias del panel, por sus variables de next/font
      // (antes eran nombres literales que no coincidían con los archivos cargados y caían a Georgia).
      // «mono» queda en la sans con cifras tabulares (ver retoque.css): ya no hay una tercera letra.
      fontFamily: {
        serif: ["var(--font-serif)", "Georgia", "'Times New Roman'", "serif"],
        sans: ["var(--font-sans)", "-apple-system", "BlinkMacSystemFont", "'Segoe UI'", "Roboto", "sans-serif"],
        mono: ["var(--font-sans)", "-apple-system", "BlinkMacSystemFont", "'Segoe UI'", "sans-serif"],
      },
      // 20/12 · una sola capa (guía única §5): sin animaciones infinitas ni la entrada de 500 ms. «fade-in-up»,
      // «shimmer», «float» y «glow» no los usaba ninguna pantalla; quedaron en docs/archivo-css/tailwind-animaciones-2026-12-20.txt.
      keyframes: {
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        scaleIn: {
          "0%": { opacity: "0", transform: "scale(0.96)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
      },
      animation: {
        "fade-in": "fadeIn 0.4s ease-out both",
        "scale-in": "scaleIn 0.25s cubic-bezier(0.16, 1, 0.3, 1) both",
      },
      boxShadow: {
        gold: "0 4px 14px 0 rgb(var(--c-gold-500) / 0.25)",
        navy: "0 10px 30px -10px rgb(var(--c-slate-950) / 0.35)",
      },
    },
  },
  plugins: [],
};

export default config;
