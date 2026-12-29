"use client";

import dynamic from "next/dynamic";

/**
 * 12/12 · Velocidad del Bot IA: el código de cada pestaña pesada se baja recién cuando se abre esa
 * pestaña (antes viajaba todo junto, unos 130 KB, aunque solo se viera «Cómo anda»).
 */
const cargando = () => (
  <p role="status" className="text-sm text-slate-700">
    Cargando…
  </p>
);

export const ProbarBotDiferido = dynamic(() => import("./probar-bot-real").then((m) => m.ProbarBotReal), { loading: cargando });
export const LaboratorioDiferido = dynamic(() => import("@/components/laboratorio/laboratorio-simple").then((m) => m.LaboratorioSimple), { loading: cargando });
export const BibliotecaDiferida = dynamic(() => import("./biblioteca-perfil").then((m) => m.BibliotecaPerfil), { loading: cargando });
export const CompararDiferido = dynamic(() => import("./comparar-versiones").then((m) => m.CompararVersiones), { loading: cargando });
export const EntrenamientoDiferido = dynamic(() => import("./entrenamiento-semanal").then((m) => m.EntrenamientoSemanal), { loading: cargando });
export const FichaNegocioDiferida = dynamic(() => import("./ficha-negocio").then((m) => m.FichaNegocio), { loading: cargando });
export const RolesPorBaseDiferido = dynamic(() => import("./roles-por-base").then((m) => m.RolesPorBase), { loading: cargando });
export const AgentesEtapa3Diferido = dynamic(() => import("./agentes-etapa3").then((m) => m.AgentesEtapa3), { loading: cargando });
export const AgentEditorDiferido = dynamic(() => import("./agent-editor").then((m) => m.AgentEditor), { loading: cargando });
