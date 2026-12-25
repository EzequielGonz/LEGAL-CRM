/**
 * Soporte de pruebas (25/12): un DOM mínimo, sin paquetes nuevos, para montar un componente real con react-dom y
 * manejarlo como lo hace una persona (escribir, Enter, Escape, clic). No es una prueba (el glob `*.test.ts` no la toma).
 *
 * Alcanza para decisiones y pedidos; no mide ni aplica estilos: lo que depende del CSS se mira en el navegador.
 * Hay que llamar a `instalarDom()` antes de cargar `react-dom/client`, y usarlo en un archivo de prueba propio.
 */

type Oyente = { f: (e: any) => void; captura: boolean };

class Emisor {
  private oyentes = new Map<string, Oyente[]>();
  addEventListener(tipo: string, f: any, op?: any) {
    const captura = typeof op === "boolean" ? op : !!op?.capture;
    const lista = this.oyentes.get(tipo) ?? [];
    if (f && !lista.some((o) => o.f === f && o.captura === captura)) this.oyentes.set(tipo, [...lista, { f, captura }]);
  }
  removeEventListener(tipo: string, f: any, op?: any) {
    const captura = typeof op === "boolean" ? op : !!op?.capture;
    this.oyentes.set(tipo, (this.oyentes.get(tipo) ?? []).filter((o) => o.f !== f || o.captura !== captura));
  }
  avisar(e: any, captura: boolean) {
    e.currentTarget = this;
    for (const o of this.oyentes.get(e.type) ?? []) if (o.captura === captura) o.f.call(this, e);
  }
}

class Nodo extends Emisor {
  parentNode: any = null;
  childNodes: any[] = [];
  nodeValue: string | null = null;
  constructor(public nodeType: number, public nodeName: string, public ownerDocument: any) { super(); }
  get parentElement() { return this.parentNode?.nodeType === 1 ? this.parentNode : null; }
  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  get firstChild() { return this.childNodes[0] ?? null; }
  get lastChild() { return this.childNodes.at(-1) ?? null; }
  get nextSibling() { return this.parentNode?.childNodes[this.parentNode.childNodes.indexOf(this) + 1] ?? null; }
  get textContent(): string { return this.nodeType === 3 ? this.nodeValue ?? "" : this.childNodes.map((n) => n.textContent).join(""); }
  set textContent(t: string) {
    if (this.nodeType === 3) { this.nodeValue = t; return; }
    this.childNodes.forEach((n) => (n.parentNode = null));
    this.childNodes = [];
    if (t) this.appendChild(this.ownerDocument.createTextNode(t));
  }
  insertBefore(n: any, antes: any) {
    n.parentNode?.removeChild(n);
    this.childNodes.splice(antes ? this.childNodes.indexOf(antes) : this.childNodes.length, 0, n);
    n.parentNode = this;
    return n;
  }
  appendChild(n: any) { return this.insertBefore(n, null); }
  removeChild(n: any) { this.childNodes.splice(this.childNodes.indexOf(n), 1); n.parentNode = null; return n; }
  remove() { this.parentNode?.removeChild(this); }
  contains(n: any): boolean { for (let x = n; x; x = x.parentNode) if (x === this) return true; return false; }
}

/** `button:not([disabled])`, `dialog[open]`, `#id`, `.clase`: selectores simples separados por comas. */
function cumple(el: Elemento, selector: string): boolean {
  return selector.split(",").some((s) => {
    const simple = (parte: string) => {
      const [, tag, resto] = parte.match(/^([a-z0-9-]*)(.*)$/i)!;
      if (tag && el.localName !== tag) return false;
      return [...resto.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]|#([\w-]+)|\.([\w-]+)/g)].every(([, attr, valor, id, clase]) =>
        attr ? el.hasAttribute(attr) && (valor === undefined || el.getAttribute(attr) === valor) : id ? el.getAttribute("id") === id : el.className.split(/\s+/).includes(clase));
    };
    const negados = [...s.matchAll(/:not\(([^)]*)\)/g)].map((x) => x[1]);
    return simple(s.replace(/:not\([^)]*\)/g, "").trim()) && !negados.some(simple);
  });
}

class Elemento extends Nodo {
  atributos = new Map<string, string>();
  localName: string;
  style: any = { setProperty() {}, removeProperty() {} };
  namespaceURI = "http://www.w3.org/1999/xhtml";
  value = ""; checked = false; files: File[] = []; open = false;
  scrollHeight = 0; clientHeight = 0; selectionStart = 0; selectionEnd = 0;
  constructor(tag: string, doc: any) { super(1, tag.toUpperCase(), doc); this.localName = tag; }
  get tagName() { return this.nodeName; }
  get className() { return this.getAttribute("class") ?? ""; }
  /** React pone el tipo de los campos como propiedad: se refleja en el atributo, como en el navegador. */
  get type() { return this.getAttribute("type") ?? (this.localName === "input" ? "text" : ""); }
  set type(t: string) { this.setAttribute("type", t); }
  /** Las opciones de un `<select>` (react-dom las recorre para marcar la elegida). */
  get options() { return this.localName === "select" ? this.querySelectorAll("option") : undefined; }
  get offsetParent() { return this.parentElement; }
  /** Como en HTML, los nombres de atributo van en minúscula (React manda «readOnly»). */
  setAttribute(k: string, v: unknown) { this.atributos.set(k.toLowerCase(), String(v)); }
  getAttribute(k: string) { return this.atributos.get(k) ?? null; }
  hasAttribute(k: string) { return this.atributos.has(k) || (k === "open" && this.open); }
  removeAttribute(k: string) { this.atributos.delete(k.toLowerCase()); }
  closest(s: string) { for (let x: any = this; x?.nodeType === 1; x = x.parentNode) if (cumple(x, s)) return x; return null; }
  querySelectorAll(s: string): any[] { return this.children.flatMap((h) => [...(cumple(h, s) ? [h] : []), ...h.querySelectorAll(s)]); }
  querySelector(s: string) { return this.querySelectorAll(s)[0] ?? null; }
  focus() { this.ownerDocument.activeElement = this; }
  blur() { this.ownerDocument.activeElement = this.ownerDocument.body; }
  scrollTo() {}
  showModal() { this.open = true; }
  close() { this.open = false; }
}

/** Pone `window`, `document` y lo demás que piden react-dom y el panel en el entorno de la prueba. Devuelve el documento. */
export function instalarDom(): any {
  const doc: any = new Nodo(9, "#document", null);
  doc.createElement = (tag: string) => new Elemento(tag, doc);
  doc.createElementNS = (ns: string, tag: string) => Object.assign(new Elemento(tag, doc), { namespaceURI: ns });
  doc.createTextNode = (t: string) => Object.assign(new Nodo(3, "#text", doc), { nodeValue: t });
  doc.documentElement = doc.appendChild(doc.createElement("html"));
  doc.querySelector = (s: string) => doc.documentElement.querySelector(s);
  doc.querySelectorAll = (s: string) => doc.documentElement.querySelectorAll(s);
  doc.body = doc.documentElement.appendChild(doc.createElement("body"));
  doc.activeElement = doc.body;
  doc.visibilityState = "visible";
  doc.oninput = null; // react-dom pregunta si el navegador conoce el evento «input».
  const ventana: any = new Emisor();
  const guardado = new Map<string, string>();
  const globales = {
    window: ventana,
    document: doc,
    HTMLElement: Elemento,
    HTMLIFrameElement: class {},
    // Pantalla angosta: la ficha se abre encima del chat.
    matchMedia: () => Object.assign(new Emisor(), { matches: false }),
    getComputedStyle: () => ({ overflowY: "visible" }),
    sessionStorage: { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => void guardado.set(k, v), removeItem: (k: string) => void guardado.delete(k), clear: () => guardado.clear() },
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  Object.assign(ventana, globales);
  doc.defaultView = ventana;
  Object.assign(ventana, { location: { hash: "" }, setTimeout: (...a: Parameters<typeof setTimeout>) => setTimeout(...a) });
  for (const [k, v] of Object.entries(globales)) Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  return doc;
}

/** Dispara un evento con su recorrido completo (baja y sube). Como en el navegador, un control deshabilitado no recibe clics. */
export function disparar(el: any, type: string, datos: Record<string, unknown> = {}): { defaultPrevented: boolean } {
  let frenado = false;
  const e: any = {
    type, target: el, bubbles: true, cancelable: true, defaultPrevented: false, timeStamp: Date.now(), ...datos,
    preventDefault() { e.defaultPrevented = true; },
    stopPropagation() { frenado = true; },
  };
  if (type === "click" && el.hasAttribute("disabled")) return e;
  const ventana = (globalThis as any).window;
  const camino: any[] = [];
  for (let x = el; x; x = x.parentNode) camino.push(x);
  if (el !== ventana) camino.push(ventana);
  for (const n of [...camino].reverse()) if (!frenado) n.avisar(e, true);
  for (const n of camino) if (!frenado) n.avisar(e, false);
  return e;
}
