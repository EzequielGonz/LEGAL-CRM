import "./servidor";
import { createRoot } from "react-dom/client";
import React, { useEffect, useState } from "react";
import { ConversationThread } from "@/components/inbox/conversation-thread";
import { Boton } from "@/components/premium/boton";
import { EVENTO_ASISTENTE } from "@/lib/asistente/eventos";
import { PERSONAS } from "./datos";
import { alCambiar, avisar, chats } from "./servidor";
import "./muestra.css";

const HORA = (iso: string) => new Date(iso).toLocaleTimeString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const etapaDe = (e: { detenido: string | null; captado: boolean; derivado: boolean }) => (e.detenido ? "Detenida: no escribirle" : e.derivado ? "Derivada" : e.captado ? "Captada: falta derivar" : "En conversación");

function Ficha({ id, avisarle }: { id: string; avisarle: (t: string) => void }) {
  const { estado, persona } = chats.get(id)!;
  return (
    <div className="space-y-3 text-sm">
      <h3 className="text-base font-semibold text-[var(--e-texto)]">{persona.nombre}</h3>
      <dl className="mj-ficha">
        <div><dt>Etapa</dt><dd>{etapaDe(estado)}</dd></div>
        <div><dt>Motivo</dt><dd>{persona.motivo}</dd></div>
        <div><dt>De dónde vino</dt><dd>Escribió por su cuenta</dd></div>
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

function Muestra() {
  const [id, setId] = useState<string | null>(() => (window.matchMedia("(min-width: 768px)").matches ? PERSONAS[0].id : null));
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
  const c = id ? chats.get(id)! : null;
  return (
    <div data-tema="juridico" className="marco-panel mj-marco">
      <header className="mj-cabeza">
        <h1>VITA Abogados <span>Chats</span></h1>
        <p>Muestra con datos inventados. No le escribe a nadie.</p>
      </header>
      <p role="status" aria-live="polite" className={aviso ? "mj-aviso" : "sr-only"}>
        <span>{aviso}</span>
        {aviso ? <Boton variante="fantasma" tamano="sm" onClick={() => setAviso("")}>Entendido</Boton> : null}
      </p>
      <main id="contenido" className="mj-cuerpo">
        <div className="marco-inbox flex min-h-0 flex-1 overflow-hidden rounded-xl border border-[var(--e-borde)] bg-[var(--e-superficie)]" data-abierto={id ? "1" : undefined}>
          <nav aria-label="Chats" className="mj-lista">
            {PERSONAS.map((p) => {
              const chat = chats.get(p.id)!;
              const ultimo = chat.mensajes.at(-1)!;
              return (
                <button key={p.id} type="button" aria-current={p.id === id ? "true" : undefined} onClick={() => { setId(p.id); setAviso(""); }}>
                  <strong>{p.nombre}</strong>
                  <time>{HORA(ultimo.created_at)}</time>
                  <span>{ultimo.body}</span>
                  <em>{etapaDe(chat.estado)}</em>
                </button>
              );
            })}
          </nav>
          <div className="mj-chat">
            {c ? (
              <>
                <button type="button" className="mj-volver" onClick={() => setId(null)}>← Volver a la lista</button>
                <ConversationThread
                  key={c.persona.id}
                  conversationId={c.persona.id}
                  aiEnabled={c.asistente}
                  canal="whatsapp"
                  entroPor="WhatsApp oficial (Meta)"
                  contact={{ id: c.persona.contacto, full_name: c.persona.nombre, phone: c.persona.telefono, email: null, area: "civil", status: c.estado.captado ? "calificado" : "en_conversacion", source: "organico_whatsapp", qualification_data: c.persona.datos }}
                  initialMessages={c.mensajes}
                  ficha={<Ficha id={c.persona.id} avisarle={setAviso} />}
                />
              </>
            ) : null}
          </div>
        </div>
      </main>
    </div>
  );
}

createRoot(document.getElementById("raiz")!).render(<Muestra />);
