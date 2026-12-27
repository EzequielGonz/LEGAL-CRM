// Construye un único archivo local. La muestra base conserva sus rutas y datos ficticios.
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');
const desde = (...p) => path.resolve(__dirname, ...p);
const leer = p => fs.readFileSync(desde(p), 'utf8');
const salida = process.argv[2] && path.resolve(process.argv[2]);
if (!salida || !salida.endsWith('.html') || fs.existsSync(salida) && !fs.readFileSync(salida,'utf8').includes('name="muestra-relieve"')) {
  throw Error('Elegí una ruta .html libre para la muestra');
}
const fuente = fs.readFileSync(desde('../../../../.claude/referencias/redes/herramientas/historias-prototipo/fonts/Manrope.ttf')).toString('base64');
const js = esbuild.buildSync({
  entryPoints:[desde('relieve.js')], bundle:true, format:'iife',
  nodePaths:(process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean),
  minify:true, write:false, legalComments:'inline', target:'es2022',
}).outputFiles[0].text;
const base = leer('../muestra-6m/index.html');
if (!base.includes('class="escena"') || !base.includes('class="m-cuerpo"')) throw Error('Revisar compatibilidad de la muestra base');
const html = base.replace(/@font-face\{[^}]*Inter Tight[^}]*\}/g, '')
  .replaceAll('muestra-6m','muestra-relieve-local')
  .replaceAll('Inter Tight','Manrope')
  .replace('</head>', () => '<meta name="muestra-relieve" content="local"><style>@font-face{font-family:Manrope;src:url(data:font/ttf;base64,'+
    fuente+') format("truetype");font-weight:200 800;font-display:swap}'+leer('materiales.css')+'</style></head>');
const sala = require('./empaquetar-sala.cjs')(leer('sala.css'),fuente);
const empaquetar = placas => html.replace('</body>', () => '<script>window.salaLocal='+JSON.stringify(placas ? sala : '').replaceAll('<','\\u003c')+';window.placasRelieve='+JSON.stringify(placas)+'</script><script>'+js.replace(/<\/script/gi,'<\\/script')+'</script></body>');
async function generar() {
  // Las vistas previas se producen también sin red, con las mismas mallas y luces.
  const { chromium } = require(process.env.PW || 'playwright');
  const browser = await chromium.launch({
    executablePath:process.env.CHROME || undefined,
    args:['--disable-background-networking','--enable-unsafe-swiftshader']
  });
  try {
    const page = await browser.newPage({offline:true});
    await page.route('**/*',route=>route.abort());
    const errores=[];
    page.on('pageerror',e=>errores.push(e.message));
    await page.setContent(empaquetar(null));
    if(errores.length) throw Error(errores.join('\n'));
    const placas=await page.evaluate(()=>window.crearPlacas());
    if(Object.keys(placas).length!==4 || Object.values(placas).some(p=>p.length<4000)) throw Error('Faltan renders');
    fs.writeFileSync(salida,empaquetar(placas));
    console.log('Muestra creada con cuatro renders locales.',fs.statSync(salida).size,'bytes');
  } finally {
    await browser.close();
  }
}
generar().catch(e=>{console.error(e);process.exitCode=1});
