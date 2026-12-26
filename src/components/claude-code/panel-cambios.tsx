"use client";
/**
 * Panel «Cambios» de Claude Code (11/12, ORDENES 20): archivos que tocó la
 * sesión respecto de main, el diff de cada uno, las verificaciones del último
 * commit y los botones «Publicar» (dos pasos, con respaldo de main) y
 * «Descartar» (archiva la sesión; la rama queda en GitHub).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { ArchivoCambiado } from "@/lib/claude-code/diff";
import { PALABRA_PUBLICAR } from "@/lib/claude-code/publicar";
import { VistaDiff } from "./vista-diff";

interface Verificacion {
  nombre: string;
  estado: "ok" | "falla" | "en_curso" | "otro";
  detalle: string | null;
  url: string | null;
}
interface Cambios {
  rama: string;
  existeRama: boolean;
  mainSha: string | null;
  adelante: number;
  atras: number;
  resumen: string;
  archivos: ArchivoCambiado[];
  verificaciones: Verificacion[];
  urlRama: string;
  urlComparacion: string;
}
interface Previa {
  rama: string;
  mainSha: string;
  adelante: number;
  atras: number;
  resumen: string;
  respaldo: string;
}

const ESTADO_ARCHIVO: Record<ArchivoCambiado["estado"], string> = { agregado: "Nuevo", modificado: "Cambiado", eliminado: "Quitado", renombrado: "Renombrado" };
const ESTADO_VERIF: Record<Verificacion["estado"], string> = { ok: "OK", falla: "Falla", en_curso: "En curso", otro: "—" };

export function PanelCambios(props: {
  sesionId: string | null;
  estadoSesion: "activa" | "publicada" | "archivada" | null;
  version: number;
  ocupado: boolean;
  onPublicada: () => void;
  onDescartada: () => void;
}) {
  const { sesionId, estadoSesion, version, ocupado, onPublicada, onDescartada } = props;
  const [datos, setDatos] = useState<Cambios | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [confirmarDescarte, setConfirmarDescarte] = useState(false);
  const [paso, setPaso] = useState<0 | 1 | 2>(0);
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [palabra, setPalabra] = useState("");
  const [publicando, setPublicando] = useState(false);
  const [resultado, setResultado] = useState<string | null>(null);
  const dialogo = useRef<HTMLDialogElement | null>(null);
  const botonPublicar = useRef<HTMLButtonElement | null>(null);

  const cargar = useCallback(async () => {
    if (!sesionId) {
      setDatos(null);
      setError(null);
      return;
    }
    setCargando(true);
    const r = await fetch(`/api/claude-code/sesiones/${sesionId}/cambios`, { cache: "no-store" }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setCargando(false);
    if (!r || !r.ok) {
      setError(d?.error ?? "No pude leer los cambios.");
      return;
    }
    setError(null);
    setDatos(d as Cambios);
  }, [sesionId]);

  useEffect(() => {
    setAbierto(null);
    setResultado(null);
    setConfirmarDescarte(false);
  }, [sesionId]);

  useEffect(() => {
    void cargar();
  }, [cargar, version]);

  async function abrirPublicar() {
    if (!sesionId) return;
    setResultado(null);
    setPalabra("");
    setPrevia(null);
    setPaso(1);
    dialogo.current?.showModal();
    const r = await fetch(`/api/claude-code/sesiones/${sesionId}/publicar`, { cache: "no-store" }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r || !r.ok) {
      setResultado(d?.error ?? "No pude preparar la publicación.");
      return;
    }
    setPrevia(d as Previa);
  }

  function cerrarDialogo() {
    dialogo.current?.close();
    setPaso(0);
    botonPublicar.current?.focus();
  }

  async function publicar() {
    if (!sesionId || !previa || palabra.trim().toUpperCase() !== PALABRA_PUBLICAR) return;
    setPublicando(true);
    const r = await fetch(`/api/claude-code/sesiones/${sesionId}/publicar`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ confirmo: true, texto: palabra, mainSha: previa.mainSha }),
    }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setPublicando(false);
    if (!r || !r.ok) {
      setResultado(d?.error ?? "No se pudo publicar.");
      return;
    }
    setResultado(`Publicado en main. Respaldo de main guardado como «${d.respaldo}».`);
    onPublicada();
    void cargar();
  }

  async function descartar() {
    if (!sesionId) return;
    const r = await fetch(`/api/claude-code/sesiones/${sesionId}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ archivar: true }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setConfirmarDescarte(false);
    if (!r || !r.ok) return setError(d?.error ?? "No pude descartar la sesión.");
    onDescartada();
  }

  const activa = estadoSesion === "activa";
  const hayCambios = (datos?.adelante ?? 0) > 0;

  return (
    <div className="cc-cambios-int">
      <div className="cc-cambios-cab">
        <h2 className="cc-cambios-titulo">Cambios</h2>
        <button type="button" className="cl-mini" onClick={() => void cargar()} disabled={!sesionId || cargando}>
          {cargando ? "Actualizando…" : "Actualizar"}
        </button>
      </div>

      {!sesionId ? <p className="cl-nota">Cuando el agente cambie archivos, aparecen acá con su diff.</p> : null}
      {error ? (
        <p className="cl-nota cl-error" role="alert">
          {error}
        </p>
      ) : null}

      {datos ? (
        <>
          <p className="cl-nota">
            Rama <code className="cc-rama">{datos.rama}</code> · {datos.resumen}
          </p>
          {datos.atras > 0 ? <p className="cl-nota cl-aviso">main avanzó {datos.atras} commits desde que salió esta rama.</p> : null}
          <p className="cc-enlaces">
            <a className="cl-mini cc-enlace" href={datos.urlComparacion} target="_blank" rel="noopener noreferrer">
              Ver en GitHub<span className="sr-only"> (se abre en una pestaña nueva)</span>
            </a>
          </p>

          {datos.verificaciones.length > 0 ? (
            <ul className="cc-verif" aria-label="Verificaciones del último commit">
              {datos.verificaciones.map((v, k) => (
                <li key={k} className={`cc-verif-item cc-verif-${v.estado}`}>
                  <span className="cc-verif-estado">{ESTADO_VERIF[v.estado]}</span>
                  {v.url ? (
                    <a href={v.url} target="_blank" rel="noopener noreferrer" className="cc-verif-nombre">
                      {v.nombre}
                    </a>
                  ) : (
                    <span className="cc-verif-nombre">{v.nombre}</span>
                  )}
                </li>
              ))}
            </ul>
          ) : hayCambios ? (
            <p className="cl-nota">Sin verificaciones todavía (la vista previa de Vercel tarda un par de minutos).</p>
          ) : null}

          <ul className="cc-archivos">
            {datos.archivos.map((a) => {
              const id = `cc-diff-${a.ruta.replace(/[^a-zA-Z0-9]/g, "-")}`;
              const esAbierto = abierto === a.ruta;
              return (
                <li key={a.ruta} className="cc-archivo">
                  <button type="button" className="cc-archivo-boton" aria-expanded={esAbierto} aria-controls={id} onClick={() => setAbierto(esAbierto ? null : a.ruta)}>
                    <span className={`cc-etiqueta cc-etiqueta-${a.estado}`}>{ESTADO_ARCHIVO[a.estado]}</span>
                    <span className="cc-archivo-ruta">{a.ruta}</span>
                    <span className="cc-archivo-cuenta">
                      <span className="cc-suma">+{a.sumas}</span> <span className="cc-resta">−{a.restas}</span>
                    </span>
                  </button>
                  {esAbierto ? (
                    <div id={id}>
                      {a.rutaAnterior ? <p className="cl-nota cc-diff-nota">Antes: {a.rutaAnterior}</p> : null}
                      <VistaDiff lineas={a.lineas} />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      ) : null}

      {sesionId ? (
        <div className="cc-acciones">
          {estadoSesion === "publicada" ? <p className="cl-nota">Esta sesión ya está publicada en main.</p> : null}
          {estadoSesion === "archivada" ? <p className="cl-nota">Sesión descartada: la rama sigue en GitHub.</p> : null}
          {activa ? (
            <>
              <button ref={botonPublicar} type="button" className="cl-boton cl-boton-fuerte" disabled={!hayCambios || ocupado} onClick={() => void abrirPublicar()}>
                Publicar en main
              </button>
              {confirmarDescarte ? (
                <div className="cc-confirmar" role="group" aria-label="Confirmar descarte">
                  <p className="cl-nota">¿Descartar esta sesión? Se archiva y la rama queda en GitHub (no se borra nada).</p>
                  <span className="cc-fila">
                    <button type="button" className="cl-boton" onClick={() => void descartar()}>
                      Sí, descartar
                    </button>
                    <button type="button" className="cl-boton" onClick={() => setConfirmarDescarte(false)}>
                      Cancelar
                    </button>
                  </span>
                </div>
              ) : (
                <button type="button" className="cl-boton" disabled={ocupado} onClick={() => setConfirmarDescarte(true)}>
                  Descartar
                </button>
              )}
              {!hayCambios && datos ? <p className="cl-nota">«Publicar» se habilita cuando haya cambios.</p> : null}
            </>
          ) : null}
        </div>
      ) : null}

      <dialog ref={dialogo} className="cc-dialogo" aria-labelledby="cc-dialogo-titulo" onClose={() => setPaso(0)}>
        <h2 id="cc-dialogo-titulo" className="cc-dialogo-titulo">
          {paso === 2 ? "Confirmá la publicación" : "Publicar en main"}
        </h2>
        {!previa && !resultado ? <p className="cl-nota">Preparando…</p> : null}
        {previa && paso === 1 && !resultado ? (
          <>
            <p className="cl-nota">Esto lleva los cambios de la rama a main, que es lo que usa el panel publicado.</p>
            <ul className="cc-dialogo-lista">
              <li>
                Rama: <code className="cc-rama">{previa.rama}</code>
              </li>
              <li>Cambios: {previa.resumen}</li>
              <li>
                Antes se guarda un respaldo de main: <code className="cc-rama">{previa.respaldo}</code> (commit {previa.mainSha.slice(0, 7)}).
              </li>
              {previa.atras > 0 ? <li className="cl-aviso">main tiene {previa.atras} commits nuevos: si chocan, la fusión se frena sin tocar nada.</li> : null}
            </ul>
            <span className="cc-fila">
              <button type="button" className="cl-boton cl-boton-fuerte" onClick={() => setPaso(2)} autoFocus>
                Seguir
              </button>
              <button type="button" className="cl-boton" onClick={cerrarDialogo}>
                Cancelar
              </button>
            </span>
          </>
        ) : null}
        {previa && paso === 2 && !resultado ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void publicar();
            }}
          >
            <label htmlFor="cc-palabra" className="cl-nota">
              Para publicar, escribí <strong>{PALABRA_PUBLICAR}</strong>:
            </label>
            <input id="cc-palabra" className="cl-input cc-palabra" value={palabra} autoComplete="off" autoFocus onChange={(e) => setPalabra(e.target.value)} />
            <span className="cc-fila">
              <button type="submit" className="cl-boton cl-boton-fuerte" disabled={publicando || palabra.trim().toUpperCase() !== PALABRA_PUBLICAR}>
                {publicando ? "Publicando…" : "Publicar en main"}
              </button>
              <button type="button" className="cl-boton" onClick={cerrarDialogo} disabled={publicando}>
                Cancelar
              </button>
            </span>
          </form>
        ) : null}
        {resultado ? (
          <>
            <p className="cl-nota" role="status">
              {resultado}
            </p>
            <button type="button" className="cl-boton" onClick={cerrarDialogo} autoFocus>
              Cerrar
            </button>
          </>
        ) : null}
      </dialog>
    </div>
  );
}
