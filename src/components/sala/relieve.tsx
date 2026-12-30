import type { SlugPerfil } from "@/lib/marca";

const trazos = {
  inicio: "M3 20V8l9-5 9 5v12M7 20V10l5-3 5 3v10M11 20v-7h2v7",
  panel: "M3 4h7v7H3zM14 4h7v4h-7zM3 15h7v5H3zM14 12h7v8h-7z",
  sala: "M12 2 2.8 7.2v9.6L12 22l9.2-5.2V7.2L12 2ZM3 7.4l9 5.2 9-5.2M12 13v9M7.5 5l9 5.2",
  oficina: "M2 21h20M4 20V5l10-2v17m0-12 6 2v10M8 8h2m-2 4h2m-2 4h2m7-3h.1m-.1 3h.1",
  buscar: "M17 17l4 4M18.5 10.5a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z",
  campana: "M10 20a2.5 2.5 0 0 0 4 0M5.5 10a6.5 6.5 0 1 1 13 0c0 4 1.5 5 2 7h-17c.5-2 2-3 2-7M12 2v1",
  menu: "M4 6h16M4 12h16M4 18h16",
  ir: "M5 12h14m-6-6 6 6-6 6",
  abrir: "M6 18 18 6M7 6h11v11",
  chat: "M20.8 11.4a8.4 8.4 0 0 1-8.8 8.4 9.7 9.7 0 0 1-4.5-1L3 20l1.3-4.5a9 9 0 0 1-1.1-4.1A8.5 8.5 0 0 1 12 3a8.5 8.5 0 0 1 8.8 8.4ZM8 10h8m-8 4h5",
  detalle: "M4 5h16M4 12h16M4 19h16M9 3v4m6 3v4m-6 3v4",
  semana: "M4 20v-7m5 7V5m6 15V9m5 11V3",
};

export function Icono({ tipo }: { tipo: keyof typeof trazos }) {
  return <svg className="sv-icono" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round"><path d={trazos[tipo]} /></svg>;
}

/** Relieves decorativos independientes de los datos. Cada familia cambia de forma y de luz. */
export function Relieve({ perfil }: { perfil: SlugPerfil }) {
  return (
    <svg viewBox="0 0 260 120" aria-hidden="true" focusable="false" className="sv-relieve" fill="none" stroke="currentColor" strokeWidth=".8">
      {Array.from({ length: 38 }, (_, i) => {
        const k = i / 37;
        const d = perfil === "juridico"
          ? `M${-10 + i * 6} 145V${67 - i * 1.6}L${82 + i * 6} ${10 - i * 1.6}V125`
          : perfil === "marketing"
            ? `M-10 ${83 + i * 2} C${105 - i} ${140 - 4 * i},${125 + i * 2} ${-115 + i * 7},275 ${68 - i * 2}`
            : perfil === "coberturas_medicas"
              ? `M-10 ${130 - i} C110 ${-160 + i * 7},130 ${240 - 3 * i},275 ${5 - i * 2}`
              : `M-5 ${65 + i * 2} L${100 + i * 2} ${54 + i} Q${128 + i * 2} ${51 + i} ${150 + i * 2} ${32 + i} L275 ${-58 + i * 1.5}`;
        return <path key={i} d={d} opacity={0.46 + 0.5 * Math.sin(Math.PI * k)} />;
      })}
    </svg>
  );
}
