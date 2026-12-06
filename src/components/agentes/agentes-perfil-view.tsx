import { createClient } from "@/lib/supabase/server";
import { CabezaPantalla } from "@/components/ui/diseno";
import { AgentEditor } from "@/components/agentes/agent-editor";
import { AgentesEtapa3 } from "@/components/agentes/agentes-etapa3";
import { ResumenSeccion } from "@/components/nivel/resumen-seccion";
import { PuntajeBots } from "@/components/agentes/puntaje-bots";
import { RolesPorBase } from "@/components/agentes/roles-por-base";
import { ProbarBotReal } from "@/components/agentes/probar-bot-real";
import { FichaNegocio } from "@/components/agentes/ficha-negocio";
import { InformeMejoras } from "@/components/agentes/informe-mejoras";
import { PestanasBot } from "@/components/agentes/pestanas-bot";
import { BibliotecaPerfil } from "@/components/agentes/biblioteca-perfil";
import { CompararVersiones } from "@/components/agentes/comparar-versiones";
import { EntrenamientoSemanal } from "@/components/agentes/entrenamiento-semanal";
import { LaboratorioSimple } from "@/components/laboratorio/laboratorio-simple";
import { NOMBRE_PERFIL, areaPrincipal, perfilValido } from "@/lib/agentes/rubro";

const NOMBRE_AREA: Record<string, string> = {
  civil: "Civil",
  penal: "Penal",
  coberturas_medicas: "Coberturas médicas",
  agencia_0km: "Autos 0 km",
  marketing: "Marketing",
};

/**
 * Bot IA de un perfil (rediseño 17/10, bloque 3), igual en los cuatro.
 * 05/12 (A5): pestañas. Cómo anda · Probar · Laboratorio · Biblioteca · Comparar · Entrenamiento ·
 * Configuración. Biblioteca y Comparar dejaron de ser páginas aparte (las rutas viejas redirigen) y el
 * Laboratorio de este perfil vive acá. Cada pestaña muestra y toca solo lo de este rubro; el servidor
 * lo comprueba. Esta pantalla no cambia nada sola: cada cambio pide confirmación.
 */
export async function AgentesPerfilView({
  perfil,
  rubroId,
  areas,
  volver,
  descripcion,
  pestana,
}: {
  perfil: string;
  rubroId: string;
  areas: string[];
  volver: string;
  descripcion: string;
  pestana?: string | null;
}) {
  const slug = perfilValido(perfil);
  if (!slug) throw new Error(`Bot IA: perfil no válido (${perfil}).`);
  const nombre = NOMBRE_PERFIL[slug];
  const supabase = createClient();
  const { data: agents, error } = await supabase.from("ai_agents").select("*").in("area", areas).order("area");
  const activos = (agents ?? []).filter((a: any) => a.active);

  const comoAnda = (
    <>
      <PuntajeBots rubroId={rubroId} />
      <ResumenSeccion
        id="agentes"
        etiqueta="Quién responde hoy"
        estado={
          (agents ?? []).length === 0
            ? "Todavía no hay un agente configurado"
            : activos.length === (agents ?? []).length
            ? "El agente responde los mensajes que entran"
            : activos.length === 0
            ? "El agente está apagado: los mensajes quedan para una persona"
            : `Responde en ${activos.length} de ${(agents ?? []).length} áreas`
        }
        detalle={<p>«Probar» responde con la misma configuración de hoy y mensajes ficticios: no escribe a nadie ni agenda citas reales.</p>}
        tono={activos.length === (agents ?? []).length && activos.length > 0 ? "ok" : "atencion"}
        puntos={(agents ?? []).map((a: any) => ({
          texto: `${NOMBRE_AREA[a.area] ?? a.area}: ${a.active ? "responde la IA" : "apagado, responde una persona"}`,
          tono: a.active ? ("ok" as const) : ("atencion" as const),
        }))}
        principal={{ texto: "Probar el bot", href: "?pestana=probar" }}
        personalizar={{ href: "?pestana=configuracion", texto: "Personalizar instrucciones" }}
      />
      <InformeMejoras perfil={perfil} />
    </>
  );

  const configuracion = (
    <>
      <FichaNegocio perfil={perfil} />
      <RolesPorBase perfil={perfil} />
      <AgentesEtapa3 perfil={perfil} rubroId={rubroId} areas={areas} volver={volver} />
      <section id="agentes-config" tabIndex={-1} aria-labelledby="agentes-config-titulo">
        <h2 id="agentes-config-titulo" className="mb-2 text-base font-semibold text-slate-900">
          Configuración que responde hoy
        </h2>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {(agents ?? []).map((agent: any) => (
            <AgentEditor key={agent.id} agent={agent} />
          ))}
          {(agents ?? []).length === 0 && <p className="text-sm text-slate-700">Todavía no hay un agente configurado para este perfil.</p>}
        </div>
      </section>
    </>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <CabezaPantalla kicker="Agentes IA" titulo="Bot IA" bajada={descripcion} />

      {error ? (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-800">
          No se pudieron leer los agentes. No significa que estén apagados: volvé a intentar.
        </p>
      ) : null}

      <PestanasBot
        etiqueta={`Secciones del bot de ${nombre}`}
        inicial={pestana}
        pestanas={[
          { id: "como-anda", titulo: "Cómo anda", ayuda: `Cifras del bot de ${nombre} y quién responde hoy.`, contenido: comoAnda },
          { id: "probar", titulo: "Probar", ayuda: "Escribí como si fueras un cliente y mirá qué responde. Es una prueba: no se envía nada a nadie.", contenido: <ProbarBotReal perfil={perfil} areas={areas} /> },
          { id: "laboratorio", titulo: "Laboratorio", ayuda: `Roles, simulador, ficha y pedidos de mejora del bot de ${nombre}. Todo pide confirmación.`, contenido: <LaboratorioSimple nombres={{ [slug]: nombre }} perfilFijo={slug} /> },
          { id: "biblioteca", titulo: "Biblioteca", ayuda: "Versiones guardadas del bot. Elegí cuál responde en las charlas reales.", contenido: <BibliotecaPerfil perfil={slug} nombre={nombre} area={areaPrincipal(slug)} /> },
          { id: "comparar", titulo: "Comparar", ayuda: "Dos versiones, las mismas preguntas, en el simulador: mirá cuál anda mejor.", contenido: <CompararVersiones perfil={slug} nombre={nombre} /> },
          { id: "entrenamiento", titulo: "Entrenamiento", ayuda: "Cada semana el bot se prueba con charlas reales anonimizadas y propone mejoras para aprobar.", contenido: <EntrenamientoSemanal perfil={slug} nombre={nombre} /> },
          { id: "configuracion", titulo: "Configuración", ayuda: "Ficha del negocio, roles por base, versiones de la biblioteca y las instrucciones que responden hoy.", contenido: configuracion },
        ]}
      />
    </div>
  );
}
