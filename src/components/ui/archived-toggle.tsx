import Link from "next/link";
import { clasesBoton } from "@/components/premium/boton";

/** Enlace para alternar entre lo activo y lo archivado (pregunta 20). */
export function ArchivedToggle({ basePath, showing }: { basePath: string; showing: boolean }) {
  return (
    <Link prefetch={false} href={showing ? basePath : `${basePath}?archivadas=1`} className={clasesBoton("fantasma", "sm")}>
      {showing ? "← Ver activas" : "Ver archivadas"}
    </Link>
  );
}
