/** 25/12: una falla al leer la base no es «no existe»: se dice que no se pudo leer y que se reintente. */
import { NextResponse } from "next/server";

export const NO_SE_LEYO_LA_BASE = "No se pudo leer la base. Probá de nuevo.";

export function noSeLeyoLaBase(donde: string, e: unknown) {
  console.error(`[${donde}] no se pudo leer la base:`, (e as { message?: string })?.message ?? e);
  return NextResponse.json({ error: NO_SE_LEYO_LA_BASE }, { status: 503 });
}
