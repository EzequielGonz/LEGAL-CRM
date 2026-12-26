/**
 * `next/navigation` para la muestra: la dirección vive en memoria, sin tocar la de la página. `armar.cjs` cambia
 * `window.location` y `window.history` por estos dos, porque la lista de Chats los usa directo.
 */
import { useSyncExternalStore } from "react";

let url = new URL("/inbox", "https://muestra.invalid");
const oyentes = new Set<() => void>();
const ir = (href: string | URL) => {
  url = new URL(href, url);
  oyentes.forEach((f) => f());
};
Object.assign(globalThis, {
  __lugar: { get pathname() { return url.pathname; }, get search() { return url.search; }, get href() { return url.href; }, get origin() { return url.origin; }, get hash() { return ""; } },
  __historia: { state: null, length: 1, pushState: (_: unknown, _t: string, h: string) => ir(h), replaceState: (_: unknown, _t: string, h: string) => ir(h), back() {} },
});
export function irA(href: string) {
  const destino = new URL(href, url);
  // Lo que no es Chats no está en la muestra: se avisa y se sigue acá.
  if (/^\/(inbox|panel\/marketing\/chats)(\/|$)/.test(destino.pathname)) ir(destino);
  else window.dispatchEvent(new CustomEvent("muestra:ir", { detail: destino.pathname + destino.search }));
}
const alOir = (f: () => void) => (oyentes.add(f), () => void oyentes.delete(f));
const usar = <T,>(f: () => T) => useSyncExternalStore(alOir, f);
let consulta = { de: "", p: new URLSearchParams() };
export const useSearchParams = () => usar(() => (consulta.de === url.search ? consulta : (consulta = { de: url.search, p: new URLSearchParams(url.search) })).p);
const router = { push: irA, replace: irA, refresh() {}, back() {}, prefetch() {} };
export const useRouter = () => router;
export const usePathname = () => usar(() => url.pathname);
let params: { id?: string } = {};
export const useParams = () =>
  usar(() => {
    const id = /[0-9a-f]{8}-[0-9a-f-]{27}$/.exec(url.pathname)?.[0];
    return params.id === id ? params : (params = { id });
  });
