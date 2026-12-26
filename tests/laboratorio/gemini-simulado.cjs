/**
 * Un Gemini de mentira para el laboratorio: contesta por partes y despacio, sin red ni gasto.
 *   node tests/laboratorio/gemini-simulado.cjs [puerto]   y después   LAB_GEMINI=http://127.0.0.1:<puerto> levantar.sh panel
 * Si el pedido dice «líneas» o «no salen», primero escribe un preámbulo y pide una herramienta. Si dice «se cae», falla a mitad.
 */
const http = require("node:http");
const PUERTO = Number(process.argv[2] ?? 54399);
const PASO_MS = 220;
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
const RESPUESTA = "Todo en orden: las líneas responden y no hay nadie esperando. Si querés, miro las campañas pausadas y te digo por qué frenaron.";

http
  .createServer(async (req, res) => {
    let crudo = "";
    for await (const x of req) crudo += x;
    const ultimo = JSON.parse(crudo || "{}").contents?.at(-1)?.parts ?? [];
    const pregunta = ultimo.map((p) => p.text ?? "").join(" ");
    const traeResultado = ultimo.some((p) => p.functionResponse);
    res.writeHead(200, { "content-type": "text/event-stream" });
    const parte = (p) => res.write(`data: ${JSON.stringify({ candidates: [{ content: { role: "model", parts: [p] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } })}\n\n`);
    if (/líneas|se cae|no salen/.test(pregunta) && !traeResultado) {
      parte({ text: "Dame un segundo que miro…" });
      await esperar(PASO_MS * 3);
      if (/se cae/.test(pregunta)) return res.destroy();
      parte({ functionCall: { name: /no salen/.test(pregunta) ? "previa_campana" : "estado_lineas", args: {} } });
      return res.end();
    }
    if (traeResultado) await esperar(PASO_MS * 4);
    for (const t of RESPUESTA.match(/.{1,12}/g)) {
      parte({ text: t });
      await esperar(PASO_MS);
    }
    res.end();
  })
  .listen(PUERTO, "127.0.0.1", () => console.log(`Gemini simulado en ${PUERTO}`));
