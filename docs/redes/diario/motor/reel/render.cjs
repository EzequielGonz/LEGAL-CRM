// Render de cuadros: Chromium sin pantalla dibuja cada cuadro en Canvas y se lo pasa a ffmpeg como JPEG.
// node render.cjs <tl.json> <salida.mkv> <portada.jpg> <cajas.json>
const path = require('path'), fs = require('fs'), http = require('http'), os = require('os'), {spawn} = require('child_process');
let chromium; try { chromium = require('playwright').chromium; } catch { chromium = require('/opt/node22/lib/node_modules/playwright').chromium; }
const ROOT = __dirname; const CACHE = process.env.MOTOR_REELS_CACHE || path.join(os.homedir(), '.cache', 'motor-reels');
const [tlPath, outMkv, outPortada, outCajas] = process.argv.slice(2);
const TL = JSON.parse(fs.readFileSync(tlPath, 'utf8'));
const TIPOS = {'.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.html': 'text/html', '.json': 'application/json', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.hdr': 'application/octet-stream'};
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u.startsWith('/cache/')) { const f = path.join(CACHE, u.slice(7)); if (q.method === 'PUT') { let b = ''; q.on('data', d => b += d); q.on('end', () => { fs.mkdirSync(path.dirname(f), {recursive: true});
      fs.writeFileSync(f, Buffer.from(b.split(',')[1], 'base64')); r.end('ok'); }); return; }
    if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, {'content-type': 'image/jpeg'}); return r.end(fs.readFileSync(f)); }
  const f = path.join(ROOT, u === '/' ? 'reel.html' : u); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, {'content-type': TIPOS[path.extname(f)] || 'application/octet-stream'}); r.end(fs.readFileSync(f));
});
srv.listen(0, '127.0.0.1', async () => {
  const t0 = Date.now(); const port = srv.address().port;
  const b = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-vsync']});
  const p = await b.newPage({viewport: {width: 1080, height: 1920}});
  p.on('pageerror', e => { console.error('ERR página', e.message); });
  p.on('console', m => { if (m.type() === 'error' && !/texImage3D|GPU stall/.test(m.text())) console.error('consola', m.text()); });
  await p.goto(`http://127.0.0.1:${port}/reel.html`); await p.waitForFunction('window.listo');
  await p.evaluate(tl => window.iniciar(tl), TL);
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(TL.fps), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'copy', outMkv], {stdio: ['pipe', 'inherit', 'inherit']});
  const cajas = {}; const N = TL.nframes; const LOTE = 12;
  for (let i = 0; i < N; i += LOTE) {
    const res = await p.evaluate(([a, n]) => window.lote(a, n), [i, Math.min(LOTE, N - i)]);
    for (const f of res) { const buf = Buffer.from(f.jpg.slice(f.jpg.indexOf(',') + 1), 'base64'); if (!ff.stdin.write(buf)) await new Promise(ok => ff.stdin.once('drain', ok)); if (f.i % 15 === 0) cajas[f.i] = f.cajas; }
    if (i % 150 === 0) process.stdout.write(`  cuadro ${i}/${N} · ${((Date.now() - t0) / 1000).toFixed(0)} s\n`);
  }
  ff.stdin.end(); await new Promise(ok => ff.on('close', ok));
  const tapa = await p.evaluate(() => window.tapa()); fs.writeFileSync(outPortada, Buffer.from(tapa.jpg.split(',')[1], 'base64')); cajas.portada = tapa.cajas;
  fs.writeFileSync(outCajas, JSON.stringify(cajas));
  await b.close(); srv.close(); console.log(`  render ${N} cuadros en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
});
