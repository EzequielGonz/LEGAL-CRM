/**
 * Laboratorio aislado · «Supabase» de mentira.
 * /rest/v1/*    → PostgREST local (base con datos inventados).
 * /storage/v1/* → archivos en memoria (no se guarda nada).
 * /laboratorio  → qué base está sirviendo (levantar.sh lo usa para no mezclar dos laboratorios).
 * Todo lo demás responde 404. Escucha solo en 127.0.0.1.
 */
import http from "node:http";

const PUERTO = Number(process.env.LAB_API ?? 54330);
const REST = Number(process.env.LAB_REST ?? 54331);
const archivos = new Map();

http
  .createServer((req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${PUERTO}`);
    if (url.pathname === "/laboratorio") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ base: process.env.LAB_DB ?? null }));
      return;
    }
    if (url.pathname.startsWith("/rest/v1")) {
      const destino = http.request(
        { host: "127.0.0.1", port: REST, method: req.method, path: (url.pathname.slice(8) || "/") + url.search, headers: { ...req.headers, host: `127.0.0.1:${REST}` } },
        (r) => { res.writeHead(r.statusCode ?? 502, r.headers); r.pipe(res); },
      );
      destino.on("error", (e) => { res.writeHead(502, { "content-type": "application/json" }); res.end(JSON.stringify({ message: `laboratorio: ${e.message}` })); });
      req.pipe(destino);
      return;
    }
    if (url.pathname.startsWith("/storage/v1")) {
      const partes = [];
      req.on("data", (d) => partes.push(d));
      req.on("end", () => {
        if (req.method === "POST" || req.method === "PUT") archivos.set(url.pathname, Buffer.concat(partes));
        const cuerpo = req.method === "GET" ? archivos.get(url.pathname) : Buffer.from(JSON.stringify({ Key: url.pathname, signedURL: `${url.pathname}?token=laboratorio` }));
        res.writeHead(cuerpo ? 200 : 404, { "content-type": req.method === "GET" ? "application/octet-stream" : "application/json" });
        res.end(cuerpo ?? "");
      });
      return;
    }
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ message: "laboratorio: sin simular" }));
  })
  .listen(PUERTO, "127.0.0.1", () => console.log(`Laboratorio: API en 127.0.0.1:${PUERTO}`));
