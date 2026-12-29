import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { seccionCss } from "./apoyo-hoja-panel";

// 4/12 · auditoría: el chat no se podía usar a 1024 px ni en el celular (columna de 160 px, hilo de 173 px, dos desplazamientos).
const hilo = readFileSync("src/components/inbox/conversation-thread.tsx", "utf8");

test("chat: el hilo es lo único que se desplaza (sin alto mínimo de 70vh ni desplazamiento del marco)", () => {
  assert.doesNotMatch(hilo, /min-h-\[70vh\]/);
  assert.doesNotMatch(hilo, /cc flex h-full min-w-0 flex-col overflow-y-auto/);
  assert.match(hilo, /cc-marco-chat relative flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden xl:flex-row/);
  assert.match(hilo, /cc-hilo flex-1 space-y-3 overflow-y-auto/);
});

test("chat: la ficha va al lado desde 1280 px y antes se abre con un botón", () => {
  assert.doesNotMatch(hilo, /lg:w-80/);
  assert.match(hilo, /xl:static[^"`]*xl:block[^"`]*xl:w-80/);
  assert.match(hilo, /aria-controls="cc-panel-ficha"/);
  // Sin comentarios: un comentario nombra «Ver ficha» y alcanzaba para pasar sin el botón.
  assert.match(hilo.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ""), /Ver ficha/);
});

test("chat: los marcos de los cuatro perfiles dejan entrar «Volver» y el hilo en el mismo alto", () => {
  for (const ruta of ["src/app/(dashboard)/inbox/layout.tsx", "src/app/panel/coberturas_medicas/chats/layout.tsx", "src/app/panel/agencia_0km/chats/layout.tsx", "src/app/panel/marketing/chats/layout.tsx"]) {
    assert.match(readFileSync(ruta, "utf8"), /<MarcoChats perfil="[a-z0-9_]+">\{children\}<\/MarcoChats>/, ruta);
  }
  // 25/12: los cuatro usan el mismo marco; la columna del chat está ahí una sola vez.
  const marco = readFileSync("src/components/chats/marco-chats.tsx", "utf8");
  assert.match(marco, /<div [^>]*className="flex min-h-0 min-w-0 flex-1 flex-col[ "][^>]*>\s*\{children\}\s*<\/div>/);
  // En el celular el alto es el de la ventana y se descuenta la barra de abajo, que tapaba el campo y «Enviar».
  assert.match(marco, /max-lg:\[\.marco-panel:has\(&\)\]:h-dvh/);
  assert.match(marco, /max-lg:\[\.lienzo-contenido:has\(&\)\]:pb-\[calc\(4\.5rem\+env\(safe-area-inset-bottom,0px\)\)\]/);
});

test("chat: la cabecera es opaca y en el celular el chat abierto ocupa la pantalla", () => {
  const css = seccionCss("vivo");
  const tramo = css.slice(css.lastIndexOf("4/12 · auditoría del chat"));
  assert.match(tramo, /backdrop-filter: none/);
  assert.match(tramo, /\.marco-inbox:has\(\.cc-marco-chat\) \{ height: calc\(100dvh - 4\.5rem\)/);
});
