import { createClient } from "@/lib/supabase/server";
import { profileCatalog } from "@/lib/plantillas";
import { TemplatesManager } from "@/components/plantillas/templates-manager";
import { EnviarPropuestas } from "@/components/plantillas/enviar-propuestas";
import { PlantillasPorUso } from "@/components/plantillas/plantillas-por-uso";
import { armarMatriz, revisionDe } from "@/lib/plantillas/por-uso";

/**
 * Sección "Plantillas de WhatsApp" de la Configuración de cada perfil
 * (pregunta 22): lectura del catálogo desde Meta por línea, estado real,
 * variables, uso y asignación por línea y propósito.
 *
 * 05/12: arriba, «Plantillas por uso» (cuál sale hoy en cada momento y cambiarla
 * a mano) y el aviso de las plantillas que hay que revisar.
 */
export async function TemplatesSection({ slug }: { slug: string }) {
  const supabase = createClient();
  const { data: profile } = await supabase
    .from("rubros")
    .select("id, name, brand_name, agent_presentation_name")
    .eq("slug", slug)
    .maybeSingle();
  // 12/12: antes devolvía nada y quedaba el título «Estado en Meta y uso» solo, sin explicación.
  if (!profile)
    return (
      <p role="status" className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-700">
        No se pudo leer el perfil para mostrar sus plantillas. Probá de nuevo en un rato.
      </p>
    );
  const catalog = await profileCatalog(profile.id);
  // Al navegador va solo lo que se muestra: ni el JSON completo de Meta ni el
  // identificador de la cuenta (de la configuración privada se ven solo los últimos dígitos).
  const matriz = armarMatriz(catalog.lines as any, catalog.templates as any, slug);
  const templates = catalog.templates.map((t) => {
    const view: Record<string, unknown> = { ...t, revision: revisionDe(t as any, slug) };
    delete view.components;
    delete view.waba_id;
    return view;
  });
  return (
    <div className="space-y-4">
      <PlantillasPorUso perfil={slug} matriz={matriz} />
      <EnviarPropuestas lines={catalog.lines as any} />
      <TemplatesManager
        profile={{
          id: profile.id,
          name: profile.name,
          hasBrand: !!profile.brand_name?.trim(),
          hasPresentation: !!profile.agent_presentation_name?.trim(),
        }}
        lines={catalog.lines as any}
        templates={templates as any}
      />
    </div>
  );
}
