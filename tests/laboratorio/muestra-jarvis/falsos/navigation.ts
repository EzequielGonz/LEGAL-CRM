/** `next/navigation` para la muestra: la dirección vive en memoria, sin tocar la de la página. */
import { useSyncExternalStore } from "react";

let consulta = new URLSearchParams();
const oyentes = new Set<() => void>();
export function irA(href: string) {
  const url = new URL(href, "https://muestra.invalid");
  consulta = new URLSearchParams(url.search);
  oyentes.forEach((f) => f());
  // Como en el panel: lo que pide la dirección se usa una vez y se saca.
  if (consulta.size) setTimeout(() => ((consulta = new URLSearchParams()), oyentes.forEach((f) => f())), 200);
  window.dispatchEvent(new CustomEvent("muestra:ir", { detail: url.pathname + url.search }));
}
export const useSearchParams = () => useSyncExternalStore((f) => (oyentes.add(f), () => oyentes.delete(f)), () => consulta);
const router = { push: irA, replace: irA, refresh() {}, back() {}, prefetch() {} };
export const useRouter = () => router;
export const usePathname = () => "/inbox";
export const useParams = () => ({});
