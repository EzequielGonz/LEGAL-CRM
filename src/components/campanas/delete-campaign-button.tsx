"use client";

import { ArchiveButton } from "@/components/ui/archive-button";

/** Antes "Borrar": ahora archiva o recupera la campaña (pregunta 20). */
export function DeleteCampaignButton({
  campaignId,
  perfil,
  campaignName,
  redirectTo,
  archived = false,
}: {
  campaignId: string;
  perfil?: string;
  campaignName: string;
  redirectTo?: string;
  archived?: boolean;
}) {
  return (
    <ArchiveButton
      endpoint={`/api/campaigns/${campaignId}/archivo${perfil ? "?perfil=" + encodeURIComponent(perfil) : ""}`}
      name={campaignName}
      archived={archived}
      kind="campaña"
      redirectTo={redirectTo}
    />
  );
}
