import "./servidor";
import { createRoot } from "react-dom/client";
import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { MarcoChats, SinChatAbierto } from "@/components/chats/marco-chats";
import { ConversationThread } from "@/components/inbox/conversation-thread";
import { Boton } from "@/components/premium/boton";
import { EVENTO_ASISTENTE } from "@/lib/asistente/eventos";
import { PERSONAS } from "./datos";
import { irA } from "./falsos/navigation";
import { alCambiar, avisar, chats } from "./servidor";
import "./muestra.css";

const NEGOCIOS = { juridico: { nombre: "VITA Abogados", chats: "/inbox" }, marketing: { nombre: "Kocos Marketing", chats: "/panel/marketing/chats" } } as const;
const etapaDe = (e: { detenido: string | null; captado: boolean; derivado: boolean }) => (e.detenido ? "Detenida: no escribirle" : e.derivado ? "Derivada" : e.captado ? "Captada: falta derivar" : "En conversación");

function Ficha({ id, avisarle }: { id: string; avisarle: (t: string) => void }) {
  const { estado, persona } = chats.get(id)!;
  return (
    <div className="space-y-3 text-sm">
      <h3 className="text-base font-semibold text-[var(--e-texto)]">{persona.nombre}</h3>
      <dl className="mj-ficha">
        <div className="min-w-0 rounded-xl border border-[var(--e-borde)] px-3 py-2"><dt>Etapa</dt><dd>{etapaDe(estado)}</dd></div>
        <div className="min-w-0 rounded-xl border border-[var(--e-borde)] px-3 py-2"><dt>Motivo</dt><dd>{persona.motivo}</dd></div>
        <div className="min-w-0 rounded-xl border border-[var(--e-borde)] px-3 py-2"><dt>De dónde vino</dt><dd>Escribió por su cuenta</dd></div>
      </dl>
      {estado.captado && !estado.derivado ? (
        <Boton
          variante="primario"
          onClick={() => {
            estado.derivado = true;
            avisar();
            document.getElementById("cc-panel-ficha")?.focus();
            avisarle("Quedó como derivada. En la muestra no se le avisa a nadie. Tocá «Jarvis» y después «Releer».");
          }}
        >
          Marcar como derivado
        </Boton>
      ) : null}
    </div>
  );
}

/** En la computadora se entra con una charla abierta; en el celular, por la lista. */
const primero = (negocio: keyof typeof NEGOCIOS) => {
  const { chats: ruta } = NEGOCIOS[negocio];
  return window.matchMedia("(min-width: 768px)").matches ? `${ruta}/${PERSONAS.find((p) => p.negocio === negocio && p.estado.captado)!.id}` : ruta;
};
irA(primero("juridico"));

function Muestra() {
  const ruta = usePathname();
  const negocio = ruta.startsWith("/panel/marketing") ? "marketing" : "juridico";
  const c = chats.get(ruta.split("/").pop()!);
  const [modo, setModo] = useState<"oscuro" | "claro">("oscuro");
  useEffect(() => void (document.documentElement.dataset.modo = modo), [modo]);
  const [aviso, setAviso] = useState("");
  const [, pintar] = useState(0);
  useEffect(() => alCambiar(() => pintar((x) => x + 1)), []);
  useEffect(() => {
    const alPreguntar = (e: Event) => {
      e.preventDefault();
      setAviso("En el panel, «Preguntarle más» abre Jarvis al costado. Esa parte no está en esta muestra.");
    };
    const alIr = (e: Event) => {
      const persona = PERSONAS.find((p) => String((e as CustomEvent).detail).includes(p.contacto));
      if (!persona) return;
      chats.get(persona.id)!.estado.captado = true;
      avisar();
      setAviso("En el panel te lleva a la ficha a marcarla. Acá quedó captada: tocá «Releer» y mirá qué sigue.");
    };
    window.addEventListener(EVENTO_ASISTENTE, alPreguntar);
    window.addEventListener("muestra:ir", alIr);
    return () => {
      window.removeEventListener(EVENTO_ASISTENTE, alPreguntar);
      window.removeEventListener("muestra:ir", alIr);
    };
  }, []);
  useEffect(() => setAviso(""), [ruta]);
  return (
    <div data-tema={negocio} className="marco-panel mj-marco">
      <header className="mj-cabeza">
        <h1>{NEGOCIOS[negocio].nombre} <span>Chats</span></h1>
        <p>Muestra con datos inventados. No le escribe a nadie.</p>
        <div className="mj-mandos">
          <Boton variante="secundario" tamano="sm" onClick={() => irA(primero(negocio === "juridico" ? "marketing" : "juridico"))}>Ver {negocio === "juridico" ? "Marketing" : "VITA"}</Boton>
          <Boton variante="secundario" tamano="sm" onClick={() => setModo(modo === "oscuro" ? "claro" : "oscuro")}>{modo === "oscuro" ? "Ver de día" : "Ver de noche"}</Boton>
        </div>
      </header>
      <p role="status" aria-live="polite" className={aviso ? "mj-aviso" : "sr-only"}>
        <span>{aviso}</span>
        {aviso ? <Boton variante="fantasma" tamano="sm" onClick={() => setAviso("")}>Entendido</Boton> : null}
      </p>
      <main id="contenido" className="mj-cuerpo">
        <MarcoChats perfil={negocio}>
          {c ? (
            <>
              <button type="button" className="mj-volver" onClick={() => irA(NEGOCIOS[negocio].chats)}>← Volver a la lista</button>
              <ConversationThread
                key={c.persona.id}
                conversationId={c.persona.id}
                aiEnabled={c.asistente}
                canal="whatsapp"
                entroPor="WhatsApp oficial (Meta)"
                contact={{ id: c.persona.contacto, full_name: c.persona.nombre, phone: c.persona.telefono, email: null, area: negocio === "marketing" ? "marketing" : c.persona.penal ? "penal" : "civil", status: c.estado.captado ? "calificado" : "en_conversacion", source: "organico_whatsapp", qualification_data: c.persona.datos }}
                initialMessages={c.mensajes}
                ficha={<Ficha id={c.persona.id} avisarle={setAviso} />}
              />
            </>
          ) : (
            <SinChatAbierto />
          )}
        </MarcoChats>
      </main>
    </div>
  );
}

createRoot(document.getElementById("raiz")!).render(<Muestra />);
