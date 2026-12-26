/**
 * Arma la muestra de Jarvis: un index.html, su código, los estilos ya compilados del panel y las texturas.
 *   node tests/laboratorio/muestra-jarvis/armar.cjs <carpeta con .next compilada> <salida> <carpeta de esbuild>
 */
const fs = require("node:fs");
const path = require("node:path");
const [compilado, salida, dirEsbuild] = process.argv.slice(2);
const raiz = path.join(__dirname, "../../..");
const esbuild = require(dirEsbuild);

(async () => {
  fs.mkdirSync(salida, { recursive: true });
  const r = await esbuild.build({
    entryPoints: [path.join(__dirname, "muestra.tsx")], bundle: true, outfile: path.join(salida, "muestra.js"), format: "iife", target: "es2022", jsx: "automatic", charset: "utf8", legalComments: "none", metafile: true,
    define: { "window.location": "__lugar", "window.history": "__historia", "process.env.NODE_ENV": '"production"', "process.env": "{}" },
    alias: { "next/link": path.join(__dirname, "falsos/link.tsx"), "next/navigation": path.join(__dirname, "falsos/navigation.ts"), "@": path.join(raiz, "src") },
    // Las hojas del panel salen compiladas, con Tailwind; de acá sale solo la del marco.
    plugins: [{ name: "css", setup: (b) => b.onLoad({ filter: /\.css$/ }, (a) => (a.path.startsWith(__dirname) ? undefined : { contents: "", loader: "css" })) }],
  });
  const css = path.join(compilado, ".next/static/css");
  // Las mismas hojas y en el mismo orden que la pantalla de Chats: la raíz, sus marcos y la página.
  const paginas = JSON.parse(fs.readFileSync(path.join(compilado, ".next/app-build-manifest.json"), "utf8")).pages;
  const deChats = ["/layout", "/panel/marketing/layout", "/panel/marketing/chats/layout", "/panel/marketing/chats/[id]/page"].flatMap((p) => paginas[p] ?? []);
  let panel = [...new Set(deChats.filter((f) => f.endsWith(".css")))].map((f) => fs.readFileSync(path.join(css, path.basename(f)), "utf8")).join("\n");
  const cache = {};
  panel = panel.replace(/@font-face\{[^}]*\}/g, (regla) => (/U\+00(00|\?\?)/i.test(regla) || !/unicode-range/.test(regla) ? regla : ""));
  panel = panel.replace(/url\(\/_next\/static\/media\/([^)]+)\)/g, (_, f) => (cache[f] ??= `url(data:font/woff2;base64,${fs.readFileSync(path.join(compilado, ".next/static/media", f)).toString("base64")})`));
  panel = panel.replace(/url\("?\/texturas\/([^)"]+)"?\)/g, 'url("texturas/$1")');
  panel = panel.replace(/url\("?\/sala\/veta\.webp"?\)/g, 'url("texturas/veta.webp")');
  fs.writeFileSync(path.join(salida, "panel.css"), panel);
  fs.cpSync(path.join(raiz, "public/texturas"), path.join(salida, "texturas"), { recursive: true });
  fs.copyFileSync(path.join(raiz, "public/sala/veta.webp"), path.join(salida, "texturas/veta.webp"));
  // Las clases que ponen las tipografías en <html>.
  const clases = [...new Set([...panel.matchAll(/\.(__variable_\w+)/g)].map((m) => m[1]))].join(" ");
  fs.writeFileSync(path.join(salida, "index.html"), `<!DOCTYPE html>
<html lang="es" data-modo="oscuro" class="${clases}" style="--font-mono:var(--font-sans);--font-cartel:var(--font-serif)">
<head>
<meta charset="utf-8">
<title>Jarvis en los chats</title>
<meta name="claude:search" content="Muestra que funciona de Jarvis adentro de los chats del panel. Se elige una charla, se toca Jarvis, la lee, dice qué pasó y qué sigue, y deja una respuesta para editar y pasar al mensaje. Aspecto de carbón, bronce y nogal. Todos los datos son inventados.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="panel.css">
<link rel="stylesheet" href="muestra.css">
</head>
<body class="antialiased"><div id="raiz"></div><script src="muestra.js"></script></body>
</html>
`);
  for (const f of fs.readdirSync(salida)) console.log(f, fs.statSync(path.join(salida, f)).size);
  const servidor = Object.keys(r.metafile.inputs).filter((f) => /-servidor|supabase\/server|server-only/.test(f));
  if (servidor.length) throw new Error(`La muestra arrastra código del servidor: ${servidor.join(", ")}`);
})().catch((e) => { console.error(e.message ?? e); process.exit(1); });
